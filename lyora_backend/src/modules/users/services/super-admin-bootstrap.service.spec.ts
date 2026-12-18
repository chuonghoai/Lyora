import { Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { UserRole } from '../../../common/enums/role.enum';
import { User } from '../entities/user.entity';
import { SuperAdminBootstrapService } from './super-admin-bootstrap.service';

describe('SuperAdminBootstrapService', () => {
  let service: SuperAdminBootstrapService;
  let userRepository: jest.Mocked<
    Pick<Repository<User>, 'findOne' | 'create' | 'save'>
  >;

  beforeEach(() => {
    userRepository = {
      findOne: jest.fn(),
      create: jest.fn((data) => data as User),
      save: jest.fn((data) => Promise.resolve(data as User)),
    };

    service = new SuperAdminBootstrapService(
      userRepository as unknown as Repository<User>,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('tự động khởi tạo tài khoản Super Admin mặc định khi chưa tồn tại', async () => {
    userRepository.findOne.mockResolvedValue(null);

    await service.onApplicationBootstrap();

    expect(userRepository.findOne).toHaveBeenCalledWith({
      where: { email: 'superadmin@gmail.com' },
      withDeleted: true,
    });
    expect(userRepository.create).toHaveBeenCalledTimes(1);
    const createdPayload = userRepository.create.mock.calls[0][0];
    expect(createdPayload.email).toBe('superadmin@gmail.com');
    expect(createdPayload.role).toBe(UserRole.SUPER_ADMIN);
    expect(createdPayload.isActive).toBe(true);
    expect(createdPayload.fullName).toBe('Quản Trị Viên Tối Cao');
    expect(createdPayload.passwordHash).toBeDefined();
    expect(
      await bcrypt.compare('123456', createdPayload.passwordHash as string),
    ).toBe(true);
    expect(userRepository.save).toHaveBeenCalledTimes(1);
  });

  it('bỏ qua khởi tạo khi tài khoản Super Admin đã tồn tại (kể cả đã soft-delete)', async () => {
    userRepository.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'superadmin@gmail.com',
      role: UserRole.SUPER_ADMIN,
    } as User);

    await service.onApplicationBootstrap();

    expect(userRepository.findOne).toHaveBeenCalledWith({
      where: { email: 'superadmin@gmail.com' },
      withDeleted: true,
    });
    expect(userRepository.create).not.toHaveBeenCalled();
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('xử lý an toàn lỗi trùng khóa 23505 (top-level code hoặc driverError.code) khi khởi tạo song song', async () => {
    userRepository.findOne.mockResolvedValue(null);
    userRepository.save.mockRejectedValueOnce({ code: '23505' });

    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();

    userRepository.save.mockRejectedValueOnce({
      driverError: { code: '23505' },
    });

    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
  });

  it('ghi log lỗi và không throw exception khi gặp lỗi DB ngoài ý muốn', async () => {
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    userRepository.findOne.mockRejectedValue(new Error('DB connection lost'));

    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
