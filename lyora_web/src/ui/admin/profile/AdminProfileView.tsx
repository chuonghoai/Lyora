import React from 'react';
import {
  AppImage,
  Button,
  ErrorState,
  formatDate,
  Input,
  LoadingState,
} from '@/core';
import { formatSizeLimitHint, useContentLimits } from '@/features/system';
import { ChangePasswordForm } from '@/ui/shared/account/ChangePasswordForm';
import { SessionManagementPanel } from '@/ui/shared/account/SessionManagementPanel';
import {
  CalendarIcon,
  CheckIcon,
  ImageIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
  TrashIcon,
  UserIcon,
} from '../components/AdminIcons';
import {
  useAdminProfileController,
  type AdminProfileTab,
} from './admin-profile.controller';

const PROFILE_TABS: Array<{ id: AdminProfileTab; label: string }> = [
  { id: 'profile', label: 'Hồ sơ cá nhân' },
  { id: 'password', label: 'Đổi mật khẩu' },
  { id: 'sessions', label: 'Phiên đăng nhập' },
];

export const AdminProfileView: React.FC = () => {
  const limits = useContentLimits();
  const ctrl = useAdminProfileController();

  if (ctrl.isLoading) {
    return (
      <div className="py-12">
        <LoadingState label="Đang tải thông tin hồ sơ quản trị..." />
      </div>
    );
  }

  if (ctrl.isError) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <ErrorState
          title="Không thể tải hồ sơ cá nhân"
          description="Kết nối tới máy chủ gặp gián đoạn. Vui lòng thử tải lại."
          onRetry={ctrl.handleRetry}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Page Header */}
      <header className="border-b border-border pb-5 space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Hồ sơ quản trị viên
        </h1>
        <p className="text-sm text-muted">
          Cập nhật thông tin cá nhân, bảo mật mật khẩu và quản lý các phiên đăng nhập đang hoạt động.
        </p>
      </header>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Rail: Identity & Role Permissions */}
        <aside className="lg:col-span-4 space-y-5">
          <section
            aria-label="Thông tin định danh quản trị"
            className="rounded-xl border border-border bg-card p-6 space-y-5"
          >
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="relative">
                {ctrl.avatarUrl ? (
                  <AppImage
                    src={ctrl.avatarUrl}
                    alt={ctrl.displayName}
                    rounded
                    className="h-24 w-24 border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full border border-border bg-secondary text-2xl font-bold text-primary-active">
                    {ctrl.avatarInitial}
                  </div>
                )}
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-card bg-success"
                />
              </div>

              <div className="space-y-1 min-w-0 w-full">
                <h2 className="text-base font-semibold text-foreground truncate">
                  {ctrl.displayName}
                </h2>
                <div>
                  <span
                    className={[
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                      ctrl.isSuperAdmin
                        ? 'border-primary/40 bg-secondary text-primary-active'
                        : 'border-secondary-strong bg-secondary text-primary',
                    ].join(' ')}
                  >
                    <ShieldCheckIcon className="w-3.5 h-3.5" />
                    <span>{ctrl.roleLabel}</span>
                  </span>
                </div>
              </div>

              <input
                ref={ctrl.fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => void ctrl.handleAvatarFileChange(e)}
                className="sr-only"
                aria-label="Chọn ảnh đại diện mới"
              />

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  isLoading={ctrl.isUploadingAvatar}
                  disabled={ctrl.isUploadingAvatar}
                  onClick={ctrl.handleTriggerAvatarUpload}
                  className="h-8 px-3 py-1 text-xs gap-1.5"
                >
                  {!ctrl.isUploadingAvatar && <ImageIcon className="w-3.5 h-3.5 text-muted" />}
                  <span>{ctrl.avatarUrl ? 'Đổi ảnh đại diện' : 'Tải ảnh lên'}</span>
                </Button>

                {ctrl.avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={ctrl.isUploadingAvatar}
                    onClick={() => void ctrl.handleRemoveAvatar()}
                    className="h-8 px-2.5 py-1 text-xs gap-1 text-error hover:bg-error/10 hover:text-error"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    <span>Gỡ ảnh</span>
                  </Button>
                )}
              </div>

              <p className="text-xs text-muted">
                Định dạng JPG, PNG, WEBP, GIF ({formatSizeLimitHint(limits.profileImageMaxSizeMb)}).
              </p>

              {ctrl.avatarError && (
                <p role="alert" className="text-xs text-error">
                  {ctrl.avatarError}
                </p>
              )}
            </div>

            <dl className="border-t border-border pt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <MailIcon className="w-4 h-4 text-muted mt-0.5" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted">Email đăng nhập</dt>
                  <dd className="text-foreground break-all">{ctrl.email || 'Chưa có'}</dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <UserIcon className="w-4 h-4 text-muted mt-0.5" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted">Vai trò hệ thống</dt>
                  <dd className="text-foreground font-medium">{ctrl.roleLabel}</dd>
                </div>
              </div>

              {ctrl.createdAt && (
                <div className="flex items-start gap-2.5">
                  <CalendarIcon className="w-4 h-4 text-muted mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs text-muted">Ngày tạo tài khoản</dt>
                    <dd className="text-foreground tabular-nums">
                      {formatDate(ctrl.createdAt)}
                    </dd>
                  </div>
                </div>
              )}
            </dl>
          </section>

          <section
            aria-label="Phạm vi quyền hạn"
            className="rounded-xl border border-border bg-card p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">
                Phạm vi quyền hạn
              </h3>
            </div>
            <ul className="space-y-2 text-xs text-muted leading-relaxed">
              {ctrl.permissionsSummary.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckIcon className="w-3.5 h-3.5 text-success mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {/* Right Workspace: Tabs */}
        <section className="lg:col-span-8 space-y-5 min-w-0">
          <div
            role="tablist"
            aria-label="Mục cài đặt tài khoản quản trị"
            className="flex items-center gap-6 border-b border-border overflow-x-auto"
          >
            {PROFILE_TABS.map((tab) => {
              const isSelected = ctrl.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => ctrl.setActiveTab(tab.id)}
                  className={[
                    'relative inline-flex items-center pb-3 text-sm whitespace-nowrap transition-colors cursor-pointer rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isSelected
                      ? 'text-primary font-semibold'
                      : 'text-muted font-medium hover:text-foreground',
                  ].join(' ')}
                >
                  <span>{tab.label}</span>
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {ctrl.activeTab === 'profile' && (
            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <div className="border-b border-border pb-4 space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Thông tin hồ sơ cá nhân
                </h2>
                <p className="text-xs text-muted">
                  Thông tin hiển thị trong Trung Tâm Quản Trị và các hội thoại nội bộ / hỗ trợ.
                </p>
              </div>

              <form onSubmit={(e) => void ctrl.handleSubmit(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="admin-profile-fullname"
                    name="fullName"
                    label="Họ và tên"
                    placeholder="Nhập họ và tên"
                    value={ctrl.formData.fullName}
                    error={ctrl.fieldErrors.fullName}
                    disabled={ctrl.isSaving}
                    maxLength={150}
                    onChange={ctrl.handleFieldChange}
                  />

                  <Input
                    id="admin-profile-phone"
                    name="phoneNumber"
                    label="Số điện thoại"
                    placeholder="Ví dụ: 0909123456"
                    value={ctrl.formData.phoneNumber}
                    error={ctrl.fieldErrors.phoneNumber}
                    disabled={ctrl.isSaving}
                    maxLength={20}
                    onChange={ctrl.handleFieldChange}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5 w-full text-left">
                    <label
                      htmlFor="admin-profile-email-readonly"
                      className="text-sm font-medium text-foreground"
                    >
                      Email đăng nhập
                    </label>
                    <div className="relative">
                      <input
                        id="admin-profile-email-readonly"
                        type="email"
                        value={ctrl.email}
                        readOnly
                        disabled
                        className="w-full px-3 py-2 pr-9 border border-border rounded-lg text-sm bg-background text-muted cursor-not-allowed"
                      />
                      <LockIcon className="w-3.5 h-3.5 text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <span className="text-xs text-muted">
                      Email đăng nhập là cố định và không thể thay đổi.
                    </span>
                  </div>

                  <Input
                    id="admin-profile-workplace"
                    name="workplace"
                    label="Chức vụ / Đơn vị"
                    placeholder="Ví dụ: Ban Quản Trị Cộng Đồng"
                    value={ctrl.formData.workplace}
                    error={ctrl.fieldErrors.workplace}
                    disabled={ctrl.isSaving}
                    maxLength={120}
                    onChange={ctrl.handleFieldChange}
                  />
                </div>

                <div className="flex flex-col gap-1.5 w-full text-left">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="admin-profile-bio"
                      className="text-sm font-medium text-foreground"
                    >
                      Giới thiệu ngắn
                    </label>
                    <span className="text-xs text-muted tabular-nums">
                      {ctrl.formData.bio.length}/300
                    </span>
                  </div>
                  <textarea
                    id="admin-profile-bio"
                    name="bio"
                    rows={4}
                    maxLength={300}
                    disabled={ctrl.isSaving}
                    value={ctrl.formData.bio}
                    onChange={ctrl.handleFieldChange}
                    placeholder="Mô tả ngắn về vai trò điều hành hoặc phạm vi phụ trách của bạn..."
                    className={[
                      'w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 disabled:bg-background disabled:text-muted/60 disabled:cursor-not-allowed transition-colors duration-150',
                      ctrl.fieldErrors.bio
                        ? 'border-error focus:border-error focus:ring-error/25'
                        : 'border-border focus:border-primary focus:ring-primary/40',
                    ].join(' ')}
                  />
                  {ctrl.fieldErrors.bio && (
                    <span role="alert" className="text-xs text-error">
                      {ctrl.fieldErrors.bio}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!ctrl.isDirty || ctrl.isSaving}
                    onClick={ctrl.handleResetForm}
                  >
                    Hoàn tác
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={ctrl.isSaving}
                    disabled={!ctrl.isDirty || ctrl.isSaving}
                  >
                    Lưu thay đổi
                  </Button>
                </div>
              </form>
            </div>
          )}

          {ctrl.activeTab === 'password' && (
            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <div className="border-b border-border pb-4 space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Đổi mật khẩu
                </h2>
                <p className="text-xs text-muted">
                  Sử dụng mật khẩu đủ mạnh để bảo vệ tài khoản quản trị. Bạn có thể chọn đăng xuất khỏi các thiết bị khác ngay sau khi đổi.
                </p>
              </div>
              <ChangePasswordForm />
            </div>
          )}

          {ctrl.activeTab === 'sessions' && (
            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <div className="border-b border-border pb-4 space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Phiên đăng nhập
                </h2>
                <p className="text-xs text-muted">
                  Kiểm tra các thiết bị đang đăng nhập, xem lại lịch sử phiên và thu hồi quyền truy cập nếu phát hiện bất thường.
                </p>
              </div>
              <SessionManagementPanel enabled={ctrl.activeTab === 'sessions'} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminProfileView;
