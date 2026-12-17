import React, { useEffect, useState } from 'react';
import { AppImage, Button, Input, toast } from '@/core';
import {
  useUploadGroupImageMutation,
  type GroupDetail,
  type GroupJoinPolicy,
  type GroupPrivacy,
  type UpdateGroupPayload,
} from '@/features/groups';
import { GlobeIcon, ImageIcon, LockIcon, PlusIcon, TrashIcon } from '../home/ClientIcons';

export interface GroupSettingsPanelProps {
  group: Pick<
    GroupDetail,
    | 'name'
    | 'description'
    | 'avatarUrl'
    | 'coverUrl'
    | 'privacy'
    | 'joinPolicy'
    | 'requirePostApproval'
    | 'joinQuestions'
    | 'rules'
  >;
  isOwner: boolean;
  isSaving: boolean;
  onSave: (payload: UpdateGroupPayload) => Promise<void>;
  onOpenDeleteGroup: () => void;
}

interface QuestionDraft {
  id: string;
  question: string;
  required: boolean;
}

interface RuleDraft {
  id: string;
  title: string;
  description: string;
}

export const GroupSettingsPanel: React.FC<GroupSettingsPanelProps> = ({
  group,
  isOwner,
  isSaving,
  onSave,
  onOpenDeleteGroup,
}) => {
  const uploadMutation = useUploadGroupImageMutation();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(group.avatarUrl);
  const [coverUrl, setCoverUrl] = useState<string | null>(group.coverUrl);
  const [privacy, setPrivacy] = useState<GroupPrivacy>(group.privacy);
  const [joinPolicy, setJoinPolicy] = useState<GroupJoinPolicy>(group.joinPolicy);
  const [requirePostApproval, setRequirePostApproval] = useState(
    group.requirePostApproval,
  );
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    group.joinQuestions.length > 0
      ? group.joinQuestions
      : [{ id: `q-${Date.now()}`, question: '', required: true }],
  );
  const [rules, setRules] = useState<RuleDraft[]>(group.rules);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setName(group.name);
    setDescription(group.description);
    setAvatarUrl(group.avatarUrl);
    setCoverUrl(group.coverUrl);
    setPrivacy(group.privacy);
    setJoinPolicy(group.joinPolicy);
    setRequirePostApproval(group.requirePostApproval);
    setQuestions(
      group.joinQuestions.length > 0
        ? group.joinQuestions
        : [{ id: `q-${Date.now()}`, question: '', required: true }],
    );
    setRules(group.rules);
  }, [group]);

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
      toast.error('Không thể tải ảnh lên. Vui lòng thử lại.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      setFormError('Tên hội nhóm cần tối thiểu 3 ký tự.');
      return;
    }

    const cleanedQuestions =
      joinPolicy === 'QUESTIONS_REQUIRED'
        ? questions
            .map((q) => ({
              id: q.id,
              question: q.question.trim(),
              required: q.required,
            }))
            .filter((q) => q.question.length >= 3)
        : [];

    if (joinPolicy === 'QUESTIONS_REQUIRED' && cleanedQuestions.length === 0) {
      setFormError('Vui lòng thêm ít nhất 1 câu hỏi khi bật chế độ trả lời câu hỏi.');
      return;
    }

    const cleanedRules = rules
      .map((r) => ({
        id: r.id,
        title: r.title.trim(),
        description: r.description.trim(),
      }))
      .filter((r) => r.title.length >= 2);

    setFormError(null);
    await onSave({
      name: name.trim(),
      description: description.trim(),
      avatarUrl,
      coverUrl,
      privacy,
      joinPolicy,
      requirePostApproval,
      joinQuestions: cleanedQuestions,
      rules: cleanedRules,
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1076px] space-y-5">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div>
          <h2 className="text-lg font-bold text-foreground">Cài đặt hội nhóm</h2>
          <p className="text-xs text-muted mt-0.5">
            Quản lý thông tin hiển thị, chế độ xét duyệt thành viên và kiểm duyệt bài viết.
          </p>
        </div>

        {formError && (
          <p
            role="alert"
            className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2 text-xs text-error"
          >
            {formError}
          </p>
        )}

        {/* Ảnh đại diện & bìa */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Ảnh đại diện nhóm</p>
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary flex items-center justify-center">
                {avatarUrl ? (
                  <AppImage
                    src={avatarUrl}
                    alt={name}
                    className="h-full w-full rounded-none object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-primary-active">
                    {name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-primary" />
                <span>Đổi ảnh đại diện</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadImage(e.target.files?.[0], 'avatar')}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Ảnh bìa nhóm</p>
            <div className="flex items-center gap-3">
              <div className="h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary/40 flex items-center justify-center text-[11px] text-muted">
                {coverUrl ? (
                  <AppImage
                    src={coverUrl}
                    alt="Ảnh bìa"
                    className="h-full w-full rounded-none object-cover"
                  />
                ) : (
                  <span>Trống</span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-primary" />
                <span>Đổi ảnh bìa</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadImage(e.target.files?.[0], 'cover')}
                />
              </label>
            </div>
          </div>
        </div>

        <Input
          label="Tên hội nhóm"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
        />

        <div className="space-y-1.5">
          <label htmlFor="settings-group-desc" className="text-sm font-medium text-foreground">
            Giới thiệu nhóm
          </label>
          <textarea
            id="settings-group-desc"
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {/* Quyền riêng tư */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Quyền riêng tư</p>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPrivacy('PUBLIC')}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left cursor-pointer ${
                privacy === 'PUBLIC'
                  ? 'border-primary bg-secondary/40'
                  : 'border-border bg-card hover:bg-background'
              }`}
            >
              <GlobeIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">Công khai</p>
                <p className="text-xs text-muted">Mọi người xem được bài viết.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPrivacy('PRIVATE')}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left cursor-pointer ${
                privacy === 'PRIVATE'
                  ? 'border-primary bg-secondary/40'
                  : 'border-border bg-card hover:bg-background'
              }`}
            >
              <LockIcon className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">Riêng tư</p>
                <p className="text-xs text-muted">Chỉ thành viên đã duyệt mới xem được.</p>
              </div>
            </button>
          </div>
        </div>

        {/* Chế độ gia nhập */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Chế độ gia nhập</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {(
              [
                { value: 'OPEN', label: 'Tự do ra vào' },
                { value: 'APPROVAL_REQUIRED', label: 'Xét duyệt thủ công' },
                { value: 'QUESTIONS_REQUIRED', label: 'Trả lời câu hỏi' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setJoinPolicy(opt.value)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  joinPolicy === opt.value
                    ? 'border-primary bg-secondary/40 text-primary-active'
                    : 'border-border bg-card text-foreground hover:bg-background'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {joinPolicy === 'QUESTIONS_REQUIRED' && (
          <div className="rounded-xl border border-border bg-background/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground">
                Câu hỏi xét duyệt ({questions.length}/3)
              </p>
              {questions.length < 3 && (
                <button
                  type="button"
                  onClick={() =>
                    setQuestions((prev) => [
                      ...prev,
                      { id: `q-${Date.now()}`, question: '', required: true },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Thêm câu hỏi</span>
                </button>
              )}
            </div>
            {questions.map((q, idx) => (
              <div key={q.id} className="flex items-center gap-2">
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
                  placeholder={`Câu hỏi ${idx + 1}...`}
                  className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-error hover:bg-error/10 cursor-pointer"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Công tắc kiểm duyệt bài viết */}
        <label className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/50 p-3.5 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Kiểm duyệt bài viết trước khi hiển thị
            </p>
            <p className="text-xs text-muted mt-0.5">
              Khi bật, bài đăng của thành viên thường sẽ ở trạng thái chờ duyệt và chỉ hiển thị công khai sau khi quản trị viên nhóm bấm duyệt.
            </p>
          </div>
          <input
            type="checkbox"
            checked={requirePostApproval}
            onChange={(e) => setRequirePostApproval(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-border accent-primary cursor-pointer"
          />
        </label>

        {/* Nội quy nhóm */}
        <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">
              Nội quy hội nhóm ({rules.length}/5)
            </p>
            {rules.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setRules((prev) => [
                    ...prev,
                    { id: `rule-${Date.now()}`, title: '', description: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Thêm nội quy</span>
              </button>
            )}
          </div>

          {rules.length === 0 ? (
            <p className="text-xs text-muted">Chưa có nội quy nào được thiết lập.</p>
          ) : (
            rules.map((rule, idx) => (
              <div
                key={rule.id}
                className="rounded-xl border border-border bg-card p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={rule.title}
                    maxLength={120}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((item) =>
                          item.id === rule.id ? { ...item, title: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder={`Tiêu đề nội quy #${idx + 1}`}
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:border-primary focus:bg-card focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRules((prev) => prev.filter((item) => item.id !== rule.id))
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-error hover:bg-error/10 cursor-pointer"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={rule.description}
                  maxLength={400}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((item) =>
                        item.id === rule.id
                          ? { ...item, description: e.target.value }
                          : item,
                      ),
                    )
                  }
                  placeholder="Mô tả chi tiết nội quy (tùy chọn)"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-primary focus:bg-card focus:outline-none"
                />
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button
            type="submit"
            variant="primary"
            isLoading={isSaving || uploadMutation.isPending}
          >
            Lưu thay đổi
          </Button>
        </div>
      </form>

      {isOwner && (
        <div className="rounded-2xl border border-error/30 bg-card p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-error">Giải tán hội nhóm</h3>
            <p className="text-xs text-muted mt-0.5">
              Xóa vĩnh viễn hội nhóm khỏi cộng đồng. Hành động này không thể hoàn tác.
            </p>
          </div>
          <Button type="button" variant="danger" onClick={onOpenDeleteGroup}>
            Giải tán nhóm
          </Button>
        </div>
      )}
    </div>
  );
};
