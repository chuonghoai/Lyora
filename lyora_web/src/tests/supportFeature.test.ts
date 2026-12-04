import { describe, expect, it, vi } from 'vitest';
import {
  resolveAdminNotificationRoute,
  type AppNotification,
} from '@/features/notifications';
import {
  createAdminGroupSchema,
  createSupportRequestSchema,
  formatSupportHistoryDetail,
  getSupportCategoryLabel,
  getSupportConversationStatusLabel,
  getSupportConversationTypeLabel,
  getSupportHistoryActionLabel,
  getSupportMemberRoleLabel,
  getSupportRequestStatusLabel,
  normalizeQueryParams,
  supportKeys,
  SupportService,
  updateAdminGroupSubjectSchema,
  type PaginatedSupportApiResponse,
  type SupportConversationSummary,
  type SupportRepository,
  type SupportRequestItem,
} from '@/features/support';

function createSupportRequestSample(
  overrides: Partial<SupportRequestItem> = {},
): SupportRequestItem {
  return {
    id: 'req-1',
    clientId: 'client-1',
    title: 'Không thể cập nhật ảnh đại diện',
    description: 'Khi tải ảnh đại diện mới hệ thống báo lỗi không xác định.',
    category: 'ACCOUNT_SUPPORT',
    status: 'PENDING',
    primaryAdminId: null,
    conversationId: null,
    acceptedAt: null,
    resolvedAt: null,
    closedAt: null,
    createdAt: '2026-12-03T01:00:00.000Z',
    updatedAt: '2026-12-03T01:00:00.000Z',
    client: null,
    primaryAdmin: null,
    conversation: null,
    ...overrides,
  };
}

function createSupportConversationSample(
  overrides: Partial<SupportConversationSummary> = {},
): SupportConversationSummary {
  return {
    id: 'conv-1',
    type: 'SUPPORT',
    subject: 'Hỗ trợ tài khoản',
    avatarUrl: null,
    status: 'ACTIVE',
    clientId: 'client-1',
    relatedEntityType: 'SUPPORT_REQUEST',
    relatedEntityId: 'req-1',
    createdBy: 'client-1',
    primaryAdminId: 'admin-1',
    closedAt: null,
    createdAt: '2026-12-03T01:05:00.000Z',
    updatedAt: '2026-12-03T01:05:00.000Z',
    client: null,
    primaryAdmin: null,
    members: [],
    requestId: 'req-1',
    activeRequestCount: 1,
    totalRequestCount: 1,
    canSendMessage: true,
    isLocked: false,
    lockReason: null,
    ...overrides,
  };
}

function createNotification(
  overrides: Partial<AppNotification> = {},
): AppNotification {
  return {
    id: 'notif-support-1',
    actorId: 'client-1',
    type: 'SUPPORT_REQUEST_CREATED',
    title: 'Yêu cầu hỗ trợ mới từ Minh Anh',
    description: 'Chủ đề: Không thể cập nhật ảnh đại diện',
    targetPath: '/admin/support?requestId=req-1',
    isRead: false,
    createdAt: '2026-12-03T01:10:00.000Z',
    actor: {
      id: 'client-1',
      fullName: 'Minh Anh',
      avatarUrl: null,
    },
    ...overrides,
  };
}

describe('createSupportRequestSchema & support labels', () => {
  it('chấp nhận dữ liệu yêu cầu hỗ trợ hợp lệ', () => {
    const parsed = createSupportRequestSchema.safeParse({
      title: '  Lỗi hiển thị bảng tin  ',
      category: 'TECHNICAL_ISSUE',
      description: '  Khi mở trang chủ trên trình duyệt, bảng tin tải chậm bất thường.  ',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.title).toBe('Lỗi hiển thị bảng tin');
      expect(parsed.data.category).toBe('TECHNICAL_ISSUE');
    }
  });

  it('trả về thông báo lỗi tiếng Việt khi thiếu tiêu đề, loại hoặc mô tả quá ngắn', () => {
    const invalid = createSupportRequestSchema.safeParse({
      title: 'Lỗi',
      category: 'INVALID_CATEGORY',
      description: 'Ngắn',
    });

    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const messages = invalid.error.issues.map((issue) => issue.message);
      expect(messages).toContain('Tiêu đề yêu cầu tối thiểu 5 ký tự');
      expect(messages).toContain('Vui lòng chọn loại yêu cầu hỗ trợ hợp lệ');
      expect(messages).toContain('Vui lòng mô tả chi tiết vấn đề tối thiểu 10 ký tự');
    }
  });

  it('trả về đầy đủ nhãn tiếng Việt cho danh mục, trạng thái, vai trò và lịch sử', () => {
    expect(getSupportCategoryLabel('ACCOUNT_SUPPORT')).toBe('Hỗ trợ tài khoản');
    expect(getSupportRequestStatusLabel('PENDING')).toBe('Chờ tiếp nhận');
    expect(getSupportRequestStatusLabel('IN_PROGRESS')).toBe('Đang xử lý');
    expect(getSupportConversationTypeLabel('ADMIN_OUTREACH')).toBe(
      'Liên hệ khiếu nại',
    );
    expect(getSupportConversationTypeLabel('ADMIN_GROUP')).toBe(
      'Nhóm nội bộ Admin',
    );
    expect(getSupportConversationStatusLabel('ACTIVE')).toBe('Đang hoạt động');
    expect(getSupportMemberRoleLabel('PRIMARY_ADMIN')).toBe('Phụ trách chính');
    expect(getSupportMemberRoleLabel('ADMIN_COLLABORATOR')).toBe('Hỗ trợ');
    expect(getSupportHistoryActionLabel('OUTREACH_INITIATED')).toBe(
      'Khởi tạo liên hệ',
    );
    expect(getSupportHistoryActionLabel('ADMIN_REMOVED')).toBe(
      'Xóa Admin hỗ trợ',
    );
    expect(getSupportHistoryActionLabel('ADMIN_GROUP_CREATED')).toBe(
      'Tạo nhóm quản trị',
    );
    expect(getSupportHistoryActionLabel('ADMIN_GROUP_OWNER_TRANSFERRED')).toBe(
      'Trao quyền trưởng nhóm',
    );
    expect(getSupportHistoryActionLabel('ADMIN_GROUP_DISSOLVED')).toBe(
      'Xóa nhóm quản trị',
    );
    expect(getSupportHistoryActionLabel('CONVERSATION_LOCKED')).toBe(
      'Khóa hội thoại hỗ trợ',
    );
    expect(
      formatSupportHistoryDetail(
        'Quản trị viên Quản Trị Viên Hệ Thống đã chuyển trạng thái từ IN_PROGRESS sang RESOLVED',
      ),
    ).toBe(
      'Quản Trị Viên Hệ Thống đã chuyển trạng thái từ Đang xử lý sang Đã giải quyết',
    );
  });

  it('kiểm tra schema tạo nhóm Admin và đổi tên nhóm Admin', () => {
    const validGroup = createAdminGroupSchema.safeParse({
      subject: '  Nhóm điều phối  ',
      memberIds: [
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      ],
    });
    expect(validGroup.success).toBe(true);

    const oneMemberGroup = createAdminGroupSchema.safeParse({
      subject: 'Nhóm ít người',
      memberIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
    });
    expect(oneMemberGroup.success).toBe(false);

    const invalidGroup = createAdminGroupSchema.safeParse({
      subject: 'A',
      memberIds: [],
    });
    expect(invalidGroup.success).toBe(false);

    const validRename = updateAdminGroupSubjectSchema.safeParse({
      subject: 'Nhóm hỗ trợ ca tối',
    });
    expect(validRename.success).toBe(true);
  });
});

describe('SupportService paginated envelope unwrapping', () => {
  it('giải nén chuẩn envelope từ TransformResponseInterceptor thành { items, meta }', async () => {
    const sampleItems = [
      createSupportRequestSample({ id: 'req-1' }),
      createSupportRequestSample({ id: 'req-2', status: 'IN_PROGRESS' }),
    ];
    const mockEnvelope: PaginatedSupportApiResponse<SupportRequestItem> = {
      success: true,
      message: 'Lấy danh sách yêu cầu hỗ trợ thành công',
      data: sampleItems,
      meta: {
        page: 2,
        limit: 10,
        totalItems: 12,
        totalPages: 2,
        hasNextPage: false,
        hasPrevPage: true,
      },
    };

    const getAdminRequestsMock = vi.fn().mockResolvedValue(mockEnvelope);
    const service = new SupportService({
      getAdminRequests: getAdminRequestsMock,
    } as unknown as SupportRepository);

    const result = await service.getAdminRequests({
      page: 2,
      limit: 10,
      status: 'PENDING',
    });

    expect(getAdminRequestsMock).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      status: 'PENDING',
    });
    expect(result).toEqual({
      items: sampleItems,
      meta: {
        page: 2,
        limit: 10,
        totalItems: 12,
        totalPages: 2,
        hasNextPage: false,
        hasPrevPage: true,
      },
    });
  });

  it('tạo fallback meta an toàn khi response.meta bị null hoặc thiếu', async () => {
    const sampleConversations = [
      createSupportConversationSample({ id: 'conv-1' }),
      createSupportConversationSample({ id: 'conv-2', type: 'ADMIN_DIRECT' }),
      createSupportConversationSample({ id: 'conv-3', type: 'ADMIN_OUTREACH' }),
    ];
    const mockEnvelope: PaginatedSupportApiResponse<SupportConversationSummary> = {
      success: true,
      data: sampleConversations,
      meta: null,
    };

    const getAdminConversationsMock = vi.fn().mockResolvedValue(mockEnvelope);
    const service = new SupportService({
      getAdminConversations: getAdminConversationsMock,
    } as unknown as SupportRepository);

    const result = await service.getAdminConversations({ page: 1, limit: 10 });

    expect(result).toEqual({
      items: sampleConversations,
      meta: {
        page: 1,
        limit: 10,
        totalItems: 3,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
  });

  it('trả về danh sách rỗng và meta an toàn nếu response.data không phải mảng', async () => {
    const mockEnvelope = {
      success: true,
      data: null,
      meta: undefined,
    } as unknown as PaginatedSupportApiResponse<SupportRequestItem>;

    const service = new SupportService({
      getClientRequests: vi.fn().mockResolvedValue(mockEnvelope),
    } as unknown as SupportRepository);

    const result = await service.getClientRequests({ page: 1, limit: 10 });

    expect(result).toEqual({
      items: [],
      meta: {
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
  });
});

describe('resolveAdminNotificationRoute cho /admin/support', () => {
  it('nhận diện đường dẫn /admin/support?tab=conversations là Hội thoại hỗ trợ', () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: 'SUPPORT_ADMIN_ASSIGNED',
          targetPath: '/admin/support?tab=conversations&conversationId=conv-1',
        }),
      ),
    ).toEqual({
      targetPath: '/admin/support?tab=conversations&conversationId=conv-1',
      isSystemFixed: false,
      destinationLabel: 'Hội thoại hỗ trợ',
    });
  });

  it('nhận diện đường dẫn /admin/support?requestId=... là Chi tiết yêu cầu hỗ trợ', () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: 'SUPPORT_REQUEST_CREATED',
          targetPath: '/admin/support?requestId=req-42',
        }),
      ),
    ).toEqual({
      targetPath: '/admin/support?requestId=req-42',
      isSystemFixed: false,
      destinationLabel: 'Chi tiết yêu cầu hỗ trợ',
    });
  });

  it('nhận diện đường dẫn /admin/messages là Hội thoại quản trị', () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: 'SUPPORT_ADMIN_ASSIGNED',
          targetPath: '/admin/messages?tab=admin&conversationId=conv-1',
        }),
      ),
    ).toEqual({
      targetPath: '/admin/messages?tab=admin&conversationId=conv-1',
      isSystemFixed: false,
      destinationLabel: 'Hội thoại quản trị',
    });
  });

  it('nhận diện đường dẫn /admin/support mặc định là Hỗ trợ người dùng', () => {
    expect(
      resolveAdminNotificationRoute(
        createNotification({
          type: 'SUPPORT_REQUEST_CREATED',
          targetPath: '/admin/support',
        }),
      ),
    ).toEqual({
      targetPath: '/admin/support',
      isSystemFixed: false,
      destinationLabel: 'Hỗ trợ người dùng',
    });
  });
});

describe('supportKeys query param normalization', () => {
  it('chuẩn hóa tham số lọc rỗng, ALL và khoảng trắng để dùng chung cache key', () => {
    expect(
      normalizeQueryParams({
        status: 'ALL',
        search: '  ',
        category: undefined,
      }),
    ).toEqual({});

    expect(
      supportKeys.adminRequestList({
        page: 1,
        scope: 'ALL',
        status: 'ALL',
        category: 'ALL',
        search: '   ',
      }),
    ).toEqual(supportKeys.adminRequestList({ page: 1 }));

    expect(
      supportKeys.adminConversationList({
        limit: 10,
        page: 1,
        type: 'ALL',
        status: 'ALL',
        search: '',
      }),
    ).toEqual(supportKeys.adminConversationList({ page: 1, limit: 10 }));

    expect(
      supportKeys.clientRequestList({
        page: 2,
        status: 'PENDING',
        search: '  tai khoan  ',
      }),
    ).toEqual(
      supportKeys.clientRequestList({
        page: 2,
        status: 'PENDING',
        search: 'tai khoan',
      }),
    );

    expect(
      supportKeys.adminSearchAdmins({
        search: '  ',
        excludeConversationId: undefined,
      }),
    ).toEqual(supportKeys.adminSearchAdmins({}));
  });
});
