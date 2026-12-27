import { isAdminRole, UserRole } from '../../../common/enums/role.enum';
import type { MessageSharedPostPreview } from '../../messages/interfaces/message.interface';
import { AiMessageType } from '../enums/ai-chat.enums';
import type { LyoraGuideEntry } from './knowledge.types';
import {
  getRoleScopeInstruction,
  LYORA_COMMON_POLICY_RULES,
} from './lyora-policy.kb';

const PROMPT_DELIMITER_REGEX =
  /<\/?(tin_nhan_nguoi_dung|bai_viet_chia_se|tin_nhan_duoc_tra_loi|tai_lieu_thao_tac)>/gi;

export function sanitizePromptDelimiters(value: string): string {
  return value.replace(PROMPT_DELIMITER_REGEX, '');
}

export function formatGuideForPrompt(guide: LyoraGuideEntry): string {
  const lines: string[] = [
    `[Tài liệu: ${guide.title}]`,
    ...(guide.routePath ? [`- Đường dẫn: ${guide.routePath}`] : []),
    `- Vị trí trên giao diện: ${guide.uiEntryPoint}`,
  ];

  if (guide.prerequisites && guide.prerequisites.length > 0) {
    lines.push(`- Điều kiện bắt buộc: ${guide.prerequisites.join('; ')}`);
  }

  lines.push('- Các bước thực hiện:');
  guide.steps.forEach((step, idx) => {
    lines.push(`  ${idx + 1}. ${step}`);
  });

  if (guide.exactUiLabels.length > 0) {
    lines.push(
      `- Nhãn nút/mục hiển thị thật: ${guide.exactUiLabels.join(', ')}`,
    );
  }

  if (guide.limitations && guide.limitations.length > 0) {
    lines.push(`- Lưu ý & giới hạn: ${guide.limitations.join('; ')}`);
  }

  return lines.join('\n');
}

export function buildAiChatSystemInstruction(
  role: UserRole,
  retrievedGuides: readonly LyoraGuideEntry[],
): string {
  const sections: string[] = [
    LYORA_COMMON_POLICY_RULES,
    '',
    getRoleScopeInstruction(role),
  ];

  if (retrievedGuides.length > 0) {
    const formattedGuides = retrievedGuides
      .map((guide) => formatGuideForPrompt(guide))
      .join('\n\n');
    sections.push(
      '',
      'TÀI LIỆU THAO TÁC THỰC TẾ ĐƯỢC TRUY XUẤT CHO CÂU HỎI NÀY (NGUỒN SỰ THẬT CHÍNH):',
      '<tai_lieu_thao_tac>',
      formattedGuides,
      '</tai_lieu_thao_tac>',
    );
  }

  return sections.join('\n');
}

export interface AiChatUserTurnContext {
  type: AiMessageType;
  content: string;
  attachedImageCount?: number;
  attachedAudioCount?: number;
  sharedPost?: MessageSharedPostPreview | null;
  replyTo?: {
    senderRole: 'USER' | 'ASSISTANT';
    content: string;
    type: AiMessageType;
  } | null;
}

export function buildAiChatUserTurnText(ctx: AiChatUserTurnContext): string {
  const parts: string[] = [];

  if (ctx.replyTo) {
    const speaker =
      ctx.replyTo.senderRole === 'ASSISTANT' ? 'Lyora AI' : 'Người dùng';
    const safeReply = sanitizePromptDelimiters(
      (ctx.replyTo.content || `[Tin nhắn ${ctx.replyTo.type}]`).slice(0, 600),
    );
    parts.push(
      `<tin_nhan_duoc_tra_loi>\nNgười gửi: ${speaker}\nNội dung: ${safeReply}\n</tin_nhan_duoc_tra_loi>`,
    );
  }

  if (ctx.sharedPost && !ctx.sharedPost.isUnavailable) {
    const authorName = sanitizePromptDelimiters(
      ctx.sharedPost.author?.fullName ?? 'Thành viên Lyora',
    );
    const postText = sanitizePromptDelimiters(
      (ctx.sharedPost.content ?? '').slice(0, 2500),
    );
    const mediaCount = Array.isArray(ctx.sharedPost.media)
      ? ctx.sharedPost.media.length
      : 0;
    const postLines = [
      `Mã bài viết: ${ctx.sharedPost.id}`,
      `Tác giả: ${authorName}`,
      `Chế độ hiển thị: ${ctx.sharedPost.visibility ?? 'Không rõ'}`,
      `Nội dung bài viết: ${postText || '(Không có nội dung văn bản)'}`,
      ...(mediaCount > 0
        ? [`Số phương tiện đính kèm trong bài viết: ${mediaCount}`]
        : []),
    ];
    parts.push(
      `<bai_viet_chia_se>\n${postLines.join('\n')}\n</bai_viet_chia_se>`,
    );
  }

  const safeContent = sanitizePromptDelimiters(ctx.content.trim());
  const mediaNotes: string[] = [];
  if ((ctx.attachedImageCount ?? 0) > 0) {
    mediaNotes.push(
      `Người dùng đính kèm ${ctx.attachedImageCount} hình ảnh trực tiếp trong lượt tin nhắn này để bạn quan sát.`,
    );
  }
  if ((ctx.attachedAudioCount ?? 0) > 0) {
    mediaNotes.push(
      'Người dùng đính kèm một tin nhắn thoại trực tiếp trong lượt tin nhắn này. Hãy lắng nghe nội dung lời nói và trả lời đúng phạm vi nền tảng Lyora.',
    );
  }
  if (ctx.type === AiMessageType.POST && !safeContent) {
    mediaNotes.push(
      'Người dùng chia sẻ bài viết Lyora ở trên mà không ghi câu hỏi cụ thể. Hãy tóm tắt ngắn gọn nội dung chính của bài viết và hỏi xem người dùng muốn giải thích thêm hay gợi ý bình luận văn minh.',
    );
  }

  if (mediaNotes.length > 0) {
    parts.push(mediaNotes.join('\n'));
  }

  parts.push(
    `<tin_nhan_nguoi_dung>\n${safeContent || '(Không có văn bản đi kèm)'}\n</tin_nhan_nguoi_dung>`,
  );

  return parts.join('\n\n');
}

export function getQuickPromptsByRole(role: UserRole): string[] {
  if (isAdminRole(role)) {
    return [
      'Hướng dẫn quy trình duyệt khiếu nại bài viết bị ẩn trên /admin/posts',
      'Cách xử lý báo cáo vi phạm và khiếu nại tài khoản trên /admin/reports',
      'Cách quản lý hội nhóm 5 tab, gắn cờ vi phạm và tạm khóa trên /admin/groups',
      'Cách cấu hình Giới hạn nội dung và kiểm tra Tình trạng hệ thống trên /admin/settings',
      'Cách tạo nhóm Admin nội bộ và quản lý phiên đăng nhập trên /admin/profile',
    ];
  }

  return [
    'Làm sao tìm bạn quanh đây, kết nối theo điểm chung và quản lý Danh sách đã chặn?',
    'Cách báo cáo vi phạm, xem Cảnh cáo vi phạm và lưu bài viết để xem lại',
    'Cách thả cảm xúc tin nhắn, dùng Tóm tắt tin nhắn AI và đổi ảnh đại diện nhóm chat',
    'Làm sao đổi mật khẩu và đăng xuất các thiết bị khác trong Quản lý phiên đăng nhập?',
    'Làm sao tạo hội nhóm cộng đồng, duyệt thành viên và kiểm duyệt bài viết?',
  ];
}
