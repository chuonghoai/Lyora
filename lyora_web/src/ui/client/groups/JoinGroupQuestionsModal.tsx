import React, { useEffect, useState } from 'react';
import { Button, ErrorState, LoadingState } from '@/core';
import type { GroupJoinQuestion } from '@/features/groups';
import { CloseIcon } from '../home/ClientIcons';

export interface JoinGroupQuestionsModalProps {
  isOpen: boolean;
  groupName: string;
  questions: GroupJoinQuestion[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (answers: Array<{ questionId: string; answer: string }>) => Promise<void>;
}

export const JoinGroupQuestionsModal: React.FC<JoinGroupQuestionsModalProps> = ({
  isOpen,
  groupName,
  questions,
  isLoading = false,
  isError = false,
  onRetry,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAnswersMap({});
      setErrorMessage(null);
    }
  }, [isOpen, groupName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || isError) return;
    for (const q of questions) {
      const value = (answersMap[q.id] ?? '').trim();
      if (q.required && !value) {
        setErrorMessage(`Vui lòng trả lời câu hỏi bắt buộc: "${q.question}"`);
        return;
      }
    }
    setErrorMessage(null);
    const payload = questions
      .map((q) => ({
        questionId: q.id,
        answer: (answersMap[q.id] ?? '').trim(),
      }))
      .filter((item) => item.answer.length > 0);
    await onSubmit(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Trả lời câu hỏi gia nhập nhóm ${groupName}`}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Trả lời câu hỏi xét duyệt
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Hoàn tất câu hỏi từ quản trị viên nhóm <strong className="text-foreground">{groupName}</strong> để gửi yêu cầu gia nhập.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {isLoading ? (
            <LoadingState
              variant="skeleton-list"
              count={2}
              label="Đang tải câu hỏi xét duyệt..."
            />
          ) : isError ? (
            <ErrorState
              compact
              title="Không thể tải câu hỏi xét duyệt"
              description="Vui lòng thử lại sau giây lát."
              onRetry={onRetry}
            />
          ) : (
            <>
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-xs text-error"
                >
                  {errorMessage}
                </p>
              )}

              {questions.map((q, index) => (
                <div key={q.id} className="space-y-1.5">
                  <label
                    htmlFor={`join-question-${q.id}`}
                    className="block text-sm font-medium text-foreground"
                  >
                    {index + 1}. {q.question}
                    {q.required && <span className="ml-1 text-error">*</span>}
                  </label>
                  <textarea
                    id={`join-question-${q.id}`}
                    rows={3}
                    maxLength={500}
                    value={answersMap[q.id] ?? ''}
                    onChange={(e) => {
                      setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }));
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Nhập câu trả lời của bạn..."
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              ))}
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isLoading || isError}
              isLoading={isSubmitting}
            >
              Gửi yêu cầu gia nhập
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
