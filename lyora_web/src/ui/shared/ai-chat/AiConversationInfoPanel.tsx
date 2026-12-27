import React, { useState } from 'react';
import { AppImage, Button, ConfirmModal, LoadingSpinner } from '@/core';
import webIconSymbol from '@/core/assets/web_icon_symbol.svg';
import {
  useAiMediaQuery,
  type AiMediaFilter,
} from '@/features/ai-chat';
import type { AiRealtimeChatController } from './useAiRealtimeChat';

export interface AiConversationInfoPanelProps {
  chat: AiRealtimeChatController;
  roleVariant: 'CLIENT' | 'ADMIN';
  onClose: () => void;
  onOpenPost: (postId: string) => void;
}

const MEDIA_FILTER_TABS: ReadonlyArray<{ id: AiMediaFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'IMAGE', label: 'Ảnh' },
  { id: 'AUDIO', label: 'Âm thanh' },
  { id: 'POST', label: 'Bài viết' },
];

export const AiConversationInfoPanel: React.FC<AiConversationInfoPanelProps> = ({
  chat,
  roleVariant,
  onClose,
  onOpenPost,
}) => {
  const [mediaFilter, setMediaFilter] = useState<AiMediaFilter>('ALL');
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);

  const mediaQuery = useAiMediaQuery(mediaFilter, {
    enabled: true,
    page: 1,
    limit: 12,
  });

  const roleLabel =
    chat.conversation?.assistantRoleLabel ||
    (roleVariant === 'ADMIN' ? 'Trợ lý Quản trị' : 'Trợ lý Lyora');
  const quickPrompts = chat.conversation?.quickPrompts ?? [];
  const mediaItems = mediaQuery.data?.items ?? [];

  const scopeBullets =
    roleVariant === 'ADMIN'
      ? [
          'Hướng dẫn thao tác toàn bộ 10 phân hệ quản trị đã hoạt động (Bảng điều khiển gồm Hoạt động nền tảng, Tương tác bài viết & Kiểm duyệt nội dung AI; Người dùng; Bài viết & Hashtag; Hội nhóm chi tiết 5 tab; Hỗ trợ; Tin nhắn; Báo cáo & Kiểm duyệt; Quản lý AI; Báo cáo & Phân tích; Cài đặt hệ thống) cùng Hồ sơ quản trị viên (/admin/profile) và hành vi phía Người dùng.',
          'Giải thích quyền hạn theo vai trò (Quản trị viên và Quản trị cấp cao với Giới hạn nội dung) cũng như các tính năng nền tảng chưa hỗ trợ.',
          'Phân tích ảnh chụp màn hình, tin nhắn thoại và tóm tắt bài viết Lyora được chia sẻ.',
          'Chỉ hỗ trợ phạm vi web Lyora, từ chối nội dung ngoài phạm vi hoặc vi phạm tiêu chuẩn cộng đồng.',
        ]
      : [
          'Hướng dẫn chi tiết cách thao tác trên web Lyora: đăng bài, lưu bài viết & lịch sử tương tác, #hashtag và @mention, tìm bạn quanh đây, hội nhóm cộng đồng, chặn người dùng, báo cáo & cảnh cáo vi phạm, nhắn tin 1-1/nhóm chat (cảm xúc & tóm tắt tin nhắn AI), đổi mật khẩu/phiên đăng nhập, khiếu nại và gửi yêu cầu hỗ trợ.',
          'Phân tích ảnh chụp màn hình lỗi/giao diện Lyora và trả lời câu hỏi qua tin nhắn thoại.',
          'Tóm tắt nội dung hoặc gợi ý bình luận văn minh cho bài viết Lyora bạn chia sẻ vào chat.',
          'Chỉ hỗ trợ phạm vi web Lyora, từ chối câu hỏi ngoài phạm vi hoặc vi phạm tiêu chuẩn cộng đồng.',
        ];

  return (
    <aside
      aria-label="Thông tin kênh Lyora AI"
      className="flex h-full w-full flex-col border-l border-border bg-card"
    >
      {/* Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <h3 className="text-sm font-bold text-foreground">
          Thông tin trợ lý
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng thông tin Lyora AI"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Identity */}
        <div className="flex flex-col items-center text-center space-y-2 pb-4 border-b border-border">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-secondary-strong/80 bg-secondary p-3.5">
            <img
              src={webIconSymbol}
              alt=""
              aria-hidden="true"
              className="h-full w-full"
            />
          </div>
          <div>
            <h4 className="text-base font-bold text-foreground">Lyora AI</h4>
            <span className="mt-1 inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-primary-active border border-secondary-strong/50">
              {roleLabel}
            </span>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Kênh trò chuyện 1-1 xuyên suốt hỗ trợ sử dụng nền tảng mạng xã hội cộng đồng Lyora.
          </p>
        </div>

        {/* Phạm vi hỗ trợ */}
        <section className="space-y-2">
          <h4 className="text-xs font-bold text-foreground">
            Phạm vi hỗ trợ theo vai trò
          </h4>
          <ul className="space-y-1.5 text-xs text-muted leading-relaxed list-disc pl-4">
            {scopeBullets.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        {/* Gợi ý nhanh */}
        {quickPrompts.length > 0 && (
          <section className="space-y-2 border-t border-border pt-4">
            <h4 className="text-xs font-bold text-foreground">
              Câu hỏi gợi ý nhanh
            </h4>
            <div className="space-y-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={chat.isStreaming || !chat.conversation?.isAiAvailable}
                  onClick={() => {
                    void chat.handleSendMessage(prompt);
                    onClose();
                  }}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-left text-xs text-foreground hover:border-secondary-strong hover:bg-secondary/40 hover:text-primary-active transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Kho ảnh / âm thanh / bài viết đã gửi */}
        <section className="space-y-2.5 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-foreground">
              Phương tiện &amp; bài viết đã gửi
            </h4>
            {mediaQuery.data && (
              <span className="text-[11px] text-muted tabular-nums">
                {mediaQuery.data.counts.all} mục
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Lọc phương tiện trong kênh Lyora AI"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {MEDIA_FILTER_TABS.map((tab) => {
              const active = mediaFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMediaFilter(tab.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-secondary text-primary-active font-semibold'
                      : 'text-muted hover:bg-background hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mediaQuery.isLoading ? (
            <div className="flex justify-center py-6">
              <LoadingSpinner size="sm" />
            </div>
          ) : mediaItems.length === 0 ? (
            <p className="rounded-xl border border-border bg-background px-3 py-4 text-center text-xs text-muted">
              Chưa có hình ảnh, bản ghi âm hoặc bài viết nào được gửi trong kênh này.
            </p>
          ) : (
            <div className="space-y-2">
              {mediaItems.map((item) => {
                if (item.type === 'IMAGE' && item.url) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        chat.handleOpenLightbox(
                          [
                            {
                              id: item.id,
                              type: 'IMAGE',
                              url: item.url!,
                              fileName: item.fileName,
                              senderName:
                                item.senderRole === 'ASSISTANT'
                                  ? 'Lyora AI'
                                  : 'Bạn',
                              createdAt: item.createdAt,
                            },
                          ],
                          0,
                        )
                      }
                      className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-background p-2 text-left hover:border-secondary-strong transition-colors cursor-pointer"
                    >
                      <AppImage
                        src={item.url}
                        alt={item.fileName || 'Hình ảnh đã gửi'}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover border border-border"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-foreground">
                          {item.fileName || 'Hình ảnh'}
                        </span>
                        <span className="block text-[11px] text-muted">
                          Ảnh đính kèm
                        </span>
                      </span>
                    </button>
                  );
                }

                if (item.type === 'POST') {
                  const postId = item.sharedPost?.id;
                  const unavailable =
                    !item.sharedPost || item.sharedPost.isUnavailable;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={unavailable || !postId}
                      onClick={() => postId && onOpenPost(postId)}
                      className="w-full rounded-xl border border-border bg-background p-2.5 text-left hover:border-secondary-strong transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span className="block text-[11px] font-semibold text-primary">
                        Bài viết Lyora
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-xs text-foreground">
                        {unavailable
                          ? 'Bài viết hiện không còn khả dụng'
                          : item.sharedPost?.content?.trim() ||
                            'Bài viết đính kèm phương tiện'}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-border bg-background p-2.5 space-y-1.5"
                  >
                    <p className="truncate text-xs font-medium text-foreground">
                      {item.fileName || 'Tin nhắn thoại'}
                    </p>
                    {item.url && (
                      <audio controls src={item.url} className="w-full h-8" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Xóa lịch sử trò chuyện */}
        <section className="border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={chat.messages.length === 0 || chat.isClearingHistory}
            onClick={() => setIsConfirmClearOpen(true)}
            className="w-full text-xs text-error border-error/30 hover:bg-error/10"
          >
            Xóa lịch sử trò chuyện
          </Button>
          <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
            Xóa toàn bộ tin nhắn cũ trong kênh Lyora AI để bắt đầu lại gọn gàng. Kênh Lyora AI vẫn luôn được giữ cố định.
          </p>
        </section>
      </div>

      <ConfirmModal
        isOpen={isConfirmClearOpen}
        onCancel={() => setIsConfirmClearOpen(false)}
        onConfirm={() => {
          setIsConfirmClearOpen(false);
          void chat.handleClearHistory();
        }}
        title="Xóa lịch sử trò chuyện với Lyora AI"
        description="Toàn bộ tin nhắn trước đó trong kênh Lyora AI sẽ bị xóa và không thể khôi phục. Bạn có chắc chắn muốn tiếp tục không?"
        confirmLabel="Xóa lịch sử"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={chat.isClearingHistory}
      />
    </aside>
  );
};
