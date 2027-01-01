import React, { useEffect, useState } from 'react';
import { AppImage, Button, Input, toast } from '@/core';
import {
  useUploadGroupImageMutation,
  type CreateGroupPayload,
  type GroupJoinPolicy,
  type GroupPrivacy,
} from '@/features/groups';
import { formatSizeLimitHint, getContentLimits } from '@/features/system';
import { CloseIcon, GlobeIcon, ImageIcon, LockIcon, PlusIcon, TrashIcon } from '../home/ClientIcons';

export interface CreateGroupModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateGroupPayload) => Promise<void>;
}

interface QuestionDraft {
  id: string;
  question: string;
  required: boolean;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const uploadMutation = useUploadGroupImageMutation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [privacy, setPrivacy] = useState<GroupPrivacy>('PUBLIC');
  const [joinPolicy, setJoinPolicy] = useState<GroupJoinPolicy>('OPEN');
  const [requirePostApproval, setRequirePostApproval] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { id: 'q-1', question: '', required: true },
  ]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setDescription('');
    setPrivacy('PUBLIC');
    setJoinPolicy('OPEN');
    setRequirePostApproval(false);
    setAvatarUrl(null);
    setCoverUrl(null);
    setQuestions([{ id: 'q-1', question: '', required: true }]);
    setErrorMessage(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const isBusy = isSubmitting || uploadMutation.isPending;

  const handleUploadImage = async (
    file: File | undefined,
    target: 'avatar' | 'cover',
  ) => {
    if (!file) return;
    try {
      const uploaded = await uploadMutation.mutateAsync(file);
      if (target === 'avatar') setAvatarUrl(uploaded.url);
      else setCoverUrl(uploaded.url);
    } catch {
      toast.error(`Không thể tải ảnh lên. Vui lòng chọn ảnh JPG, PNG hoặc WEBP (${formatSizeLimitHint(getContentLimits().groupImageMaxSizeMb)}).`);
    }
  };

  const handleAddQuestion = () => {
    if (questions.length >= 3) return;
    setQuestions((prev) => [
      ...prev,
      { id: `q-${Date.now()}`, question: '', required: true },
    ]);
  };

  const handleRemoveQuestion = (id: string) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 3) {
      setErrorMessage('Tên hội nhóm cần tối thiểu 3 ký tự.');
      return;
    }

    const cleanedQuestions =
      joinPolicy === 'QUESTIONS_REQUIRED'
        ? questions
            .map((q) => ({
              question: q.question.trim(),
              required: q.required,
            }))
            .filter((q) => q.question.length >= 3)
        : undefined;

    if (
      joinPolicy === 'QUESTIONS_REQUIRED' &&
      (!cleanedQuestions || cleanedQuestions.length === 0)
    ) {
      setErrorMessage('Vui lòng nhập ít nhất 1 câu hỏi xét duyệt (tối thiểu 3 ký tự).');
      return;
    }

    setErrorMessage(null);
    await onSubmit({
      name: trimmedName,
      description: description.trim() || undefined,
      avatarUrl,
      coverUrl,
      privacy,
      joinPolicy,
      requirePostApproval,
      joinQuestions: cleanedQuestions,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tạo hội nhóm cộng đồng mới"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">Tạo hội nhóm mới</h2>
            <p className="text-xs text-muted">
              Bạn sẽ tự động trở thành Quản trị viên chính của hội nhóm này.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5"
        >
          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error"
            >
              {errorMessage}
            </p>
          )}

          {/* Ảnh bìa & Ảnh đại diện nhóm */}
          <div className="space-y-3">
            <div className="relative h-32 w-full overflow-hidden rounded-xl border border-border bg-secondary/35">
              {coverUrl ? (
                <AppImage
                  src={coverUrl}
                  alt="Ảnh bìa nhóm"
                  className="h-full w-full rounded-none object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                  Chưa có ảnh bìa nhóm
                </div>
              )}
              <label className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:bg-background cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-primary" />
                <span>{uploadMutation.isPending ? 'Đang tải...' : 'Chọn ảnh bìa'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadImage(file, 'cover');
                  }}
                />
              </label>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary flex items-center justify-center">
                {avatarUrl ? (
                  <AppImage
                    src={avatarUrl}
                    alt="Ảnh đại diện nhóm"
                    className="h-full w-full rounded-none object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-primary-active">
                    {name.trim().charAt(0).toUpperCase() || 'N'}
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-background cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-primary" />
                <span>Tải ảnh đại diện nhóm</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadImage(file, 'avatar');
                  }}
                />
              </label>
            </div>
          </div>

          <Input
            label="Tên hội nhóm *"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Ví dụ: Cộng đồng Yêu nhiếp ảnh Việt Nam"
            maxLength={120}
          />

          <div className="space-y-1.5">
            <label htmlFor="create-group-desc" className="text-sm font-medium text-foreground">
              Mô tả nhóm
            </label>
            <textarea
              id="create-group-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Giới thiệu ngắn gọn về chủ đề và mục đích của hội nhóm..."
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Quyền riêng tư */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Quyền riêng tư</p>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPrivacy('PUBLIC')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  privacy === 'PUBLIC'
                    ? 'border-primary bg-secondary/40'
                    : 'border-border bg-card hover:bg-background'
                }`}
              >
                <GlobeIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Công khai</p>
                  <p className="text-xs text-muted">
                    Mọi người đều có thể tìm thấy và xem bài viết trong nhóm.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPrivacy('PRIVATE')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  privacy === 'PRIVATE'
                    ? 'border-primary bg-secondary/40'
                    : 'border-border bg-card hover:bg-background'
                }`}
              >
                <LockIcon className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Riêng tư</p>
                  <p className="text-xs text-muted">
                    Chỉ thành viên trong nhóm mới xem được bài viết và danh sách thành viên.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Chế độ gia nhập */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Chế độ gia nhập thành viên</p>
            <div className="grid gap-2">
              {(
                [
                  {
                    value: 'OPEN',
                    title: 'Tự do ra vào',
                    desc: 'Thành viên bấm Tham gia là vào nhóm ngay lập tức.',
                  },
                  {
                    value: 'APPROVAL_REQUIRED',
                    title: 'Xét duyệt thủ công',
                    desc: 'Người dùng gửi yêu cầu và chờ quản trị viên nhóm bấm duyệt.',
                  },
                  {
                    value: 'QUESTIONS_REQUIRED',
                    title: 'Trả lời câu hỏi xét duyệt',
                    desc: 'Người xin vào phải trả lời câu hỏi trước khi quản trị viên xét duyệt.',
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setJoinPolicy(option.value)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    joinPolicy === option.value
                      ? 'border-primary bg-secondary/40'
                      : 'border-border bg-card hover:bg-background'
                  }`}
                >
                  <p className="text-sm font-semibold text-foreground">{option.title}</p>
                  <p className="text-xs text-muted">{option.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {joinPolicy === 'QUESTIONS_REQUIRED' && (
            <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground">
                  Câu hỏi xét duyệt thành viên ({questions.length}/3)
                </p>
                {questions.length < 3 && (
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Thêm câu hỏi</span>
                  </button>
                )}
              </div>

              {questions.map((q, idx) => (
                <div key={q.id} className="flex items-start gap-2">
                  <input
                    type="text"
                    value={q.question}
                    maxLength={240}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item) =>
                          item.id === q.id ? { ...item, question: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder={`Câu hỏi ${idx + 1} (ví dụ: Vì sao bạn muốn tham gia nhóm?)`}
                    className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      aria-label="Xóa câu hỏi"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Kiểm duyệt bài viết */}
          <label className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/50 p-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Bật kiểm duyệt bài viết thành viên
              </p>
              <p className="text-xs text-muted mt-0.5">
                Khi bật, bài đăng mới của thành viên sẽ tạm mờ và chờ quản trị viên duyệt trước khi hiển thị công khai.
              </p>
            </div>
            <input
              type="checkbox"
              checked={requirePostApproval}
              onChange={(e) => setRequirePostApproval(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={onClose}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isBusy}
            >
              Tạo hội nhóm
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
