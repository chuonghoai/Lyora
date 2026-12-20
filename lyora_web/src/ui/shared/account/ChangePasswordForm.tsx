import React, { useId, useState } from 'react';
import { Button, Input, isApiError, toast } from '@/core';
import {
  changePasswordSchema,
  mapZodFieldErrors,
  useChangePasswordMutation,
} from '@/features/auth';

export interface ChangePasswordFormProps {
  onSuccess?: () => void;
}

interface PasswordFormState {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  revokeOtherSessions: boolean;
}

const INITIAL_FORM_STATE: PasswordFormState = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
  revokeOtherSessions: false,
};

const EyeIcon: React.FC<{ open: boolean }> = ({ open }) =>
  open ? (
    <svg
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
      />
    </svg>
  ) : (
    <svg
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
      />
    </svg>
  );

export const ChangePasswordForm: React.FC<ChangePasswordFormProps> = ({ onSuccess }) => {
  const idPrefix = useId();
  const [form, setForm] = useState<PasswordFormState>(INITIAL_FORM_STATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const changePasswordMutation = useChangePasswordMutation();

  const handleFieldChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, type, value, checked } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setErrors((prev) => {
      if (!prev[name] && !prev._form) return prev;
      const next = { ...prev };
      delete next[name];
      delete next._form;
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});

    const parsed = changePasswordSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(mapZodFieldErrors(parsed.error));
      return;
    }

    try {
      const result = await changePasswordMutation.mutateAsync({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: Boolean(parsed.data.revokeOtherSessions),
      });

      setForm(INITIAL_FORM_STATE);
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);

      if (result.revokedOtherSessionsCount > 0) {
        toast.success(
          `Đổi mật khẩu thành công. Đã đăng xuất khỏi ${result.revokedOtherSessionsCount} thiết bị khác.`,
        );
      } else {
        toast.success('Đổi mật khẩu thành công.');
      }

      onSuccess?.();
    } catch (error) {
      const message = isApiError(error)
        ? error.message || 'Không thể đổi mật khẩu. Vui lòng thử lại.'
        : 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.';
      setErrors({ _form: message });
    }
  };

  const renderToggleButton = (visible: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? `Ẩn ${label}` : `Hiện ${label}`}
      className="inline-flex h-full items-center justify-center px-3 text-muted hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-r-lg"
      disabled={changePasswordMutation.isPending}
    >
      <EyeIcon open={visible} />
    </button>
  );

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      {errors._form && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-error/10 px-3.5 py-2.5 text-sm text-error"
        >
          {errors._form}
        </div>
      )}

      <Input
        id={`${idPrefix}-current`}
        name="currentPassword"
        type={showCurrent ? 'text' : 'password'}
        label="Mật khẩu hiện tại"
        placeholder="Nhập mật khẩu hiện tại"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={handleFieldChange}
        error={errors.currentPassword}
        disabled={changePasswordMutation.isPending}
        endAdornment={renderToggleButton(
          showCurrent,
          () => setShowCurrent((prev) => !prev),
          'mật khẩu hiện tại',
        )}
      />

      <Input
        id={`${idPrefix}-new`}
        name="newPassword"
        type={showNew ? 'text' : 'password'}
        label="Mật khẩu mới"
        placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
        helperText="Mật khẩu cần từ 6 đến 128 ký tự và khác mật khẩu hiện tại."
        autoComplete="new-password"
        value={form.newPassword}
        onChange={handleFieldChange}
        error={errors.newPassword}
        disabled={changePasswordMutation.isPending}
        endAdornment={renderToggleButton(
          showNew,
          () => setShowNew((prev) => !prev),
          'mật khẩu mới',
        )}
      />

      <Input
        id={`${idPrefix}-confirm`}
        name="confirmPassword"
        type={showConfirm ? 'text' : 'password'}
        label="Xác nhận mật khẩu mới"
        placeholder="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        value={form.confirmPassword}
        onChange={handleFieldChange}
        error={errors.confirmPassword}
        disabled={changePasswordMutation.isPending}
        endAdornment={renderToggleButton(
          showConfirm,
          () => setShowConfirm((prev) => !prev),
          'xác nhận mật khẩu mới',
        )}
      />

      <label
        htmlFor={`${idPrefix}-revoke`}
        className="flex items-start gap-2.5 rounded-xl border border-border bg-background/60 px-3.5 py-3 text-sm text-foreground cursor-pointer select-none"
      >
        <input
          id={`${idPrefix}-revoke`}
          name="revokeOtherSessions"
          type="checkbox"
          checked={form.revokeOtherSessions}
          onChange={handleFieldChange}
          disabled={changePasswordMutation.isPending}
          className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer"
        />
        <span className="leading-snug">
          <span className="block font-medium text-foreground">
            Đăng xuất khỏi tất cả các thiết bị khác
          </span>
          <span className="block text-xs text-muted mt-0.5">
            Khuyến nghị bật khi bạn nghi ngờ tài khoản đã được đăng nhập ở nơi khác.
          </span>
        </span>
      </label>

      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary" isLoading={changePasswordMutation.isPending}>
          Cập nhật mật khẩu
        </Button>
      </div>
    </form>
  );
};
