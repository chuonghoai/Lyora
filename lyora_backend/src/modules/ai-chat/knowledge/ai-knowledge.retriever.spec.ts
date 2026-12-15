import { UserRole } from '../../../common/enums/role.enum';
import { buildAiChatSystemInstruction } from './ai-chat-prompt.builder';
import { AiKnowledgeRetriever, foldVietnamese } from './ai-knowledge.retriever';

describe('AiKnowledgeRetriever & Playbook Integrity', () => {
  const retriever = new AiKnowledgeRetriever();

  it('validates schema integrity across all playbooks (unique IDs, non-empty steps/keywords, valid relatedGuideIds)', () => {
    const guides = retriever.getAllGuides();
    expect(guides.length).toBeGreaterThanOrEqual(24);

    const ids = new Set<string>();
    for (const guide of guides) {
      expect(guide.id.trim().length).toBeGreaterThan(0);
      expect(ids.has(guide.id)).toBe(false);
      ids.add(guide.id);

      expect(guide.title.trim().length).toBeGreaterThan(0);
      expect(guide.uiEntryPoint.trim().length).toBeGreaterThan(0);
      expect(guide.steps.length).toBeGreaterThan(0);
      expect(guide.keywords.length).toBeGreaterThan(0);
      expect(guide.sourceFiles.length).toBeGreaterThan(0);
      expect(guide.lastVerifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }

    for (const guide of guides) {
      for (const relatedId of guide.relatedGuideIds ?? []) {
        expect(ids.has(relatedId)).toBe(true);
      }
    }
  });

  it('strictly isolates ADMIN playbooks from CLIENT queries (0 admin leakage)', () => {
    const adminQueries = [
      'Làm sao khóa tài khoản người dùng trên /admin/users?',
      'Hướng dẫn duyệt khiếu nại bài viết ở /admin/posts',
      'Cách gắn cờ vi phạm ảnh đại diện và ảnh bìa người dùng',
      'Tạo nhóm Admin nội bộ trong /admin/messages như thế nào?',
      'Tiếp nhận yêu cầu hỗ trợ ở /admin/support',
      'Bảng điều khiển thống kê /admin có những mục nào sắp ra mắt?',
      'Cách ghim và cấm hashtag trên /admin/posts',
      'Xem biểu đồ hoạt động nền tảng 24 giờ và bảng xếp hạng lượt thích ở đâu?',
      'Bài viết bị AI chặn trong mục Kiểm duyệt nội dung trên /admin duyệt thế nào?',
    ];

    for (const query of adminQueries) {
      const result = retriever.retrieve(UserRole.CLIENT, query);
      expect(result.guides.every((g) => g.audience !== 'ADMIN')).toBe(true);

      const prompt = buildAiChatSystemInstruction(
        UserRole.CLIENT,
        result.guides,
      );
      expect(prompt).not.toContain('Quản lý người dùng (/admin/users');
      expect(prompt).not.toContain('Tạo nhóm Admin');
      expect(prompt).not.toContain('Quản lý Hashtag');
      expect(prompt).not.toContain('/admin/posts/likes-leaderboard');
    }
  });

  it('retrieves accurate playbooks in Top 3 for common CLIENT and ADMIN operational queries', () => {
    const benchmark: Array<{
      role: UserRole;
      query: string;
      expectedId: string;
    }> = [
      {
        role: UserRole.CLIENT,
        query: 'làm sao đổi avt và ảnh bìa hồ sơ?',
        expectedId: 'client-profile-edit-and-violation',
      },
      {
        role: UserRole.CLIENT,
        query: 'bai viet bi an thi gui khieu nai o dau?',
        expectedId: 'client-post-appeal',
      },
      {
        role: UserRole.CLIENT,
        query: 'cách tạo gr nhóm chat với bạn bè và chuyển quyền trưởng nhóm',
        expectedId: 'client-group-chat-management',
      },
      {
        role: UserRole.CLIENT,
        query: 'chỉnh cỡ chữ lớn hơn và giảm hiệu ứng chuyển động ở đâu',
        expectedId: 'client-settings-and-accessibility',
      },
      {
        role: UserRole.CLIENT,
        query: 'làm sao bật dark mode chế độ tối trên Lyora?',
        expectedId: 'common-unsupported-features',
      },
      {
        role: UserRole.CLIENT,
        query: 'gửi yêu cầu hỗ trợ tới quản trị viên ở đâu?',
        expectedId: 'client-support-requests',
      },
      {
        role: UserRole.CLIENT,
        query: 'dùng gợi ý viết bài AI chọn giọng điệu thế nào',
        expectedId: 'client-post-ai-suggestion',
      },
      {
        role: UserRole.CLIENT,
        query: 'làm sao gọi video call cho bạn bè',
        expectedId: 'common-unsupported-features',
      },
      {
        role: UserRole.ADMIN,
        query: 'cách khóa tài khoản user vi phạm trên /admin/users',
        expectedId: 'admin-users-management',
      },
      {
        role: UserRole.ADMIN,
        query: 'quy trình duyệt hoặc từ chối khiếu nại bài viết ở /admin/posts',
        expectedId: 'admin-post-appeals',
      },
      {
        role: UserRole.ADMIN,
        query: 'tạo nhóm admin và chuyển quyền phụ trách chính',
        expectedId: 'admin-messages-group-management',
      },
      {
        role: UserRole.ADMIN,
        query: 'gắn cờ vi phạm ảnh đại diện người dùng ở đâu',
        expectedId: 'admin-user-detail-and-violation-flag',
      },
      {
        role: UserRole.CLIENT,
        query: 'cách dùng #hashtag và @mention trong bài viết và bình luận',
        expectedId: 'client-hashtag-and-mention',
      },
      {
        role: UserRole.CLIENT,
        query: 'gõ @Minh trong bình luận được nhắc tối đa mấy người',
        expectedId: 'client-hashtag-and-mention',
      },
      {
        role: UserRole.CLIENT,
        query: 'tìm bài viết gắn #congnghe hoặc xem chủ đề nổi bật ở đâu',
        expectedId: 'client-search-posts-by-hashtag',
      },
      {
        role: UserRole.CLIENT,
        query: 'cách tìm kiếm bài viết theo hashtag và sắp xếp phổ biến nhất',
        expectedId: 'client-search-posts-by-hashtag',
      },
      {
        role: UserRole.ADMIN,
        query:
          'xem biểu đồ hoạt động nền tảng 24 khung giờ và chọn ngày trước trên /admin',
        expectedId: 'admin-dashboard-activity-and-widgets',
      },
      {
        role: UserRole.ADMIN,
        query: 'xem bảng xếp hạng lượt thích bài viết theo tháng ở đâu',
        expectedId: 'admin-dashboard-activity-and-widgets',
      },
      {
        role: UserRole.ADMIN,
        query:
          'xem bài viết bị AI chặn trong mục kiểm duyệt nội dung trên dashboard',
        expectedId: 'admin-dashboard-activity-and-widgets',
      },
      {
        role: UserRole.ADMIN,
        query:
          'cách ghim, cấm hashtag và lọc bài viết theo nhiều hashtag trên /admin/posts',
        expectedId: 'admin-hashtags-management-and-filter',
      },
    ];

    for (const testCase of benchmark) {
      const result = retriever.retrieve(testCase.role, testCase.query);
      const top3Ids = result.guides.slice(0, 3).map((g) => g.id);
      expect(top3Ids).toContain(testCase.expectedId);
    }
  });

  it('folds Vietnamese diacritics and đ consistently', () => {
    expect(foldVietnamese('Đăng nhập & Đổi ảnh đại diện')).toBe(
      'dang nhap doi anh dai dien',
    );
  });
});
