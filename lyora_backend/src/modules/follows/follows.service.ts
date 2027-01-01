import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { isAdminRole } from '../../common/enums/role.enum';
import { UserBlocksService } from '../blocks/blocks.service';
import { User } from '../users/entities/user.entity';
import { UserFollow } from './entities/user-follow.entity';

export interface FollowStatusResponse {
  isFollowing: boolean;
  followersCount: number;
  followingCount: number;
}

@Injectable()
export class FollowsService {
  constructor(
    @InjectRepository(UserFollow)
    private readonly userFollowRepository: Repository<UserFollow>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Optional()
    private readonly userBlocksService?: UserBlocksService,
  ) {}

  async followUser(
    followerId: string,
    targetUserId: string,
  ): Promise<FollowStatusResponse> {
    if (followerId === targetUserId) {
      throw new BadRequestException('Bạn không thể tự theo dõi chính mình');
    }

    const target = await this.userRepository.findOne({
      where: { id: targetUserId, isActive: true },
      select: ['id', 'role'],
    });
    if (!target) {
      throw new NotFoundException('Không tìm thấy người dùng để theo dõi');
    }
    if (isAdminRole(target.role)) {
      throw new ForbiddenException(
        'Không thể theo dõi tài khoản quản trị viên',
      );
    }

    if (
      this.userBlocksService &&
      (await this.userBlocksService.isAnyBlockedBetween(
        followerId,
        targetUserId,
      ))
    ) {
      throw new ForbiddenException(
        'Không thể theo dõi người dùng đang có trạng thái chặn',
      );
    }

    const existing = await this.userFollowRepository.findOne({
      where: { followerId, followingId: targetUserId },
      withDeleted: true,
    });

    if (existing) {
      if (existing.deletedAt) {
        existing.deletedAt = null;
        await this.userFollowRepository.save(existing);
      }
    } else {
      await this.userFollowRepository.save(
        this.userFollowRepository.create({
          followerId,
          followingId: targetUserId,
        }),
      );
    }

    return this.getFollowStatus(followerId, targetUserId);
  }

  async unfollowUser(
    followerId: string,
    targetUserId: string,
  ): Promise<FollowStatusResponse> {
    const existing = await this.userFollowRepository.findOne({
      where: { followerId, followingId: targetUserId, deletedAt: IsNull() },
    });
    if (existing) {
      await this.userFollowRepository.softRemove(existing);
    }
    return this.getFollowStatus(followerId, targetUserId);
  }

  async getFollowStatus(
    viewerId: string | undefined,
    targetUserId: string,
  ): Promise<FollowStatusResponse> {
    const [counts, isFollowing] = await Promise.all([
      this.getFollowCounts(targetUserId),
      viewerId && viewerId !== targetUserId
        ? this.isFollowing(viewerId, targetUserId)
        : Promise.resolve(false),
    ]);
    return {
      isFollowing,
      followersCount: counts.followersCount,
      followingCount: counts.followingCount,
    };
  }

  async getFollowCounts(
    userId: string,
  ): Promise<{ followersCount: number; followingCount: number }> {
    const [followersCount, followingCount] = await Promise.all([
      this.userFollowRepository.count({
        where: { followingId: userId, deletedAt: IsNull() },
      }),
      this.userFollowRepository.count({
        where: { followerId: userId, deletedAt: IsNull() },
      }),
    ]);
    return { followersCount, followingCount };
  }

  async isFollowing(
    followerId: string,
    targetUserId: string,
  ): Promise<boolean> {
    const row = await this.userFollowRepository.findOne({
      where: { followerId, followingId: targetUserId, deletedAt: IsNull() },
      select: { id: true },
    });
    return Boolean(row);
  }

  async getFollowerIds(userId: string): Promise<string[]> {
    const rows = await this.userFollowRepository.find({
      where: { followingId: userId, deletedAt: IsNull() },
      select: { followerId: true },
    });
    return rows.map((row) => row.followerId);
  }

  async removeMutualFollows(userA: string, userB: string): Promise<void> {
    await this.userFollowRepository
      .createQueryBuilder()
      .softDelete()
      .from(UserFollow)
      .where(
        '((follower_id = :a AND following_id = :b) OR (follower_id = :b AND following_id = :a)) AND "deletedAt" IS NULL',
        { a: userA, b: userB },
      )
      .execute();
  }
}
