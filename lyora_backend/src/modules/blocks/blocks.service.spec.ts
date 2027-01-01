import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { REDIS_KEYS } from '../../common/constants/redis-keys.constant';
import { UserRole } from '../../common/enums/role.enum';
import { RedisService } from '../../redis/redis.service';
import { Friendship } from '../friends/entities/friendship.entity';
import { FriendshipStatus } from '../friends/enums/friendship-status.enum';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { User } from '../users/entities/user.entity';
import { UserBlocksService } from './blocks.service';
import { BlockedUsersQueryDto } from './dto/blocked-users-query.dto';
import { UserBlock } from './entities/user-block.entity';

describe('UserBlocksService', () => {
  let service: UserBlocksService;
  let userBlockRepo: jest.Mocked<Partial<Repository<UserBlock>>>;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let friendshipRepo: jest.Mocked<Partial<Repository<Friendship>>>;
  let dataSource: jest.Mocked<Partial<DataSource>>;
  let redisService: jest.Mocked<Partial<RedisService>>;
  let realtimeGateway: jest.Mocked<Partial<RealtimeGateway>>;

  const blockerId = '11111111-1111-4111-8111-111111111111';
  const targetId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    userBlockRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((v) => v as UserBlock),
      save: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    userRepo = {
      findOne: jest.fn(),
    };
    friendshipRepo = {
      createQueryBuilder: jest.fn(),
      remove: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };
    redisService = {
      del: jest.fn().mockResolvedValue(undefined),
    };
    realtimeGateway = {
      emitToUser: jest.fn(),
    };

    service = new UserBlocksService(
      userBlockRepo as Repository<UserBlock>,
      userRepo as Repository<User>,
      friendshipRepo as Repository<Friendship>,
      dataSource as DataSource,
      redisService as RedisService,
      realtimeGateway as RealtimeGateway,
    );
  });

  it('từ chối tự chặn chính mình', async () => {
    await expect(service.blockUser(blockerId, blockerId)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('từ chối chặn tài khoản quản trị viên', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue({
      id: targetId,
      fullName: 'Quản trị viên',
      role: UserRole.ADMIN,
    });

    await expect(service.blockUser(blockerId, targetId)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('chặn người đang là bạn bè sẽ giữ nguyên ACCEPTED, trả isFriend=true, xóa cache feed 2 chiều và phát socket', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue({
      id: targetId,
      fullName: 'Nguyễn Minh Quân',
      avatarUrl: 'https://cdn/q.png',
      workplace: 'Lyora',
      location: 'TP.HCM',
      role: UserRole.CLIENT,
    });

    const createdRecord = {
      id: 'block-1',
      blockerId,
      blockedId: targetId,
      createdAt: new Date('2026-12-16T00:00:00.000Z'),
    } as UserBlock;

    const txBlockRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v: Partial<UserBlock>) => v),
      save: jest.fn().mockResolvedValue(createdRecord),
    };
    const txFriendshipQb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 'f-1',
        userId: blockerId,
        friendId: targetId,
        status: FriendshipStatus.ACCEPTED,
      }),
    };
    const txFriendshipRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(txFriendshipQb),
      remove: jest.fn(),
    };

    (dataSource.transaction as jest.Mock).mockImplementation(
      async (cb: (manager: unknown) => Promise<unknown>) =>
        cb({
          getRepository: (entity: unknown) =>
            entity === UserBlock ? txBlockRepo : txFriendshipRepo,
        }),
    );

    const res = await service.blockUser(blockerId, targetId);

    expect(res.blockedUserId).toBe(targetId);
    expect(res.isBlockedByMe).toBe(true);
    expect(res.isFriend).toBe(true);
    expect(txFriendshipRepo.remove).not.toHaveBeenCalled();

    expect(redisService.del).toHaveBeenCalledWith(
      REDIS_KEYS.feedSnapshot(blockerId, 'all'),
    );
    expect(redisService.del).toHaveBeenCalledWith(
      REDIS_KEYS.feedSnapshot(blockerId, 'friends'),
    );
    expect(redisService.del).toHaveBeenCalledWith(
      REDIS_KEYS.feedSnapshot(targetId, 'all'),
    );
    expect(redisService.del).toHaveBeenCalledWith(
      REDIS_KEYS.feedSnapshot(targetId, 'friends'),
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      blockerId,
      'user.block.updated',
      { targetUserId: targetId, isBlockedByMe: true },
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      targetId,
      'user.block.updated',
      { targetUserId: blockerId, isBlockedByPartner: true },
    );
  });

  it('chặn người đang có lời mời kết bạn PENDING sẽ tự động gỡ lời mời và trả isFriend=false', async () => {
    (userRepo.findOne as jest.Mock).mockResolvedValue({
      id: targetId,
      fullName: 'Trần Văn B',
      avatarUrl: null,
      workplace: null,
      location: null,
      role: UserRole.CLIENT,
    });

    const pendingRelation = {
      id: 'f-pending',
      userId: targetId,
      friendId: blockerId,
      status: FriendshipStatus.PENDING,
    } as Friendship;

    const txBlockRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v: Partial<UserBlock>) => v),
      save: jest.fn().mockResolvedValue({
        id: 'block-2',
        blockerId,
        blockedId: targetId,
        createdAt: new Date('2026-12-16T00:00:00.000Z'),
      }),
    };
    const txFriendshipRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(pendingRelation),
      }),
      remove: jest.fn().mockResolvedValue(pendingRelation),
    };

    (dataSource.transaction as jest.Mock).mockImplementation(
      async (cb: (manager: unknown) => Promise<unknown>) =>
        cb({
          getRepository: (entity: unknown) =>
            entity === UserBlock ? txBlockRepo : txFriendshipRepo,
        }),
    );

    const res = await service.blockUser(blockerId, targetId);

    expect(res.isFriend).toBe(false);
    expect(txFriendshipRepo.remove).toHaveBeenCalledWith(pendingRelation);
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      blockerId,
      'friendship.updated',
      { userId: targetId, friendshipStatus: 'NONE' },
    );
  });

  it('unblockUser xóa bản ghi chặn, xóa cache feed 2 chiều và phát socket', async () => {
    const existing = {
      id: 'block-1',
      blockerId,
      blockedId: targetId,
    } as UserBlock;
    (userBlockRepo.findOne as jest.Mock).mockResolvedValue(existing);
    (userBlockRepo.remove as jest.Mock).mockResolvedValue(existing);

    const res = await service.unblockUser(blockerId, targetId);

    expect(res).toEqual({
      unblockedUserId: targetId,
      isBlockedByMe: false,
    });
    expect(userBlockRepo.remove).toHaveBeenCalledWith(existing);
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      blockerId,
      'user.block.updated',
      { targetUserId: targetId, isBlockedByMe: false },
    );
    expect(realtimeGateway.emitToUser).toHaveBeenCalledWith(
      targetId,
      'user.block.updated',
      { targetUserId: blockerId, isBlockedByPartner: false },
    );
  });

  it('unblockUser ném NotFoundException nếu chưa chặn', async () => {
    (userBlockRepo.findOne as jest.Mock).mockResolvedValue(null);

    await expect(service.unblockUser(blockerId, targetId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('getBlockStatus phân biệt chính xác 2 chiều chặn', async () => {
    (userBlockRepo.find as jest.Mock).mockResolvedValue([
      { blockerId, blockedId: targetId },
    ]);

    const status = await service.getBlockStatus(blockerId, targetId);
    expect(status).toEqual({
      isBlockedByMe: true,
      isBlockedByTarget: false,
      isAnyBlocked: true,
    });
  });

  it('BlockedUsersQueryDto chấp nhận limit=100 và từ chối limit=101', async () => {
    const validDto = plainToInstance(BlockedUsersQueryDto, {
      page: '1',
      limit: '100',
    });
    const validErrors = await validate(validDto);
    expect(validErrors).toHaveLength(0);
    expect(validDto.page).toBe(1);
    expect(validDto.limit).toBe(100);

    const invalidDto = plainToInstance(BlockedUsersQueryDto, {
      page: '1',
      limit: '101',
    });
    const invalidErrors = await validate(invalidDto);
    expect(invalidErrors.length).toBeGreaterThan(0);
    expect(invalidErrors[0].property).toBe('limit');
  });

  it('getBlockedUsers hỗ trợ limit=100 và giới hạn tối đa ở 100', async () => {
    const qb = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    (userBlockRepo.createQueryBuilder as jest.Mock).mockReturnValue(qb);

    const res100 = await service.getBlockedUsers(blockerId, {
      page: 1,
      limit: 100,
    });
    expect(qb.take).toHaveBeenCalledWith(100);
    expect(res100.meta.limit).toBe(100);

    const res150 = await service.getBlockedUsers(blockerId, {
      page: 1,
      limit: 150,
    });
    expect(qb.take).toHaveBeenLastCalledWith(100);
    expect(res150.meta.limit).toBe(100);
  });
});
