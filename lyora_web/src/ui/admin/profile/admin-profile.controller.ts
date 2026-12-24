import { useEffect, useMemo, useRef, useState } from 'react';
import { isApiError, toast, useAuthStore } from '@/core';
import {
  updateExtendedProfileSchema,
  useProfilePageQuery,
  useUpdateExtendedProfileMutation,
  useUploadProfileImageMutation,
} from '@/features/user';
import {
  exceedsSizeLimit,
  formatSizeLimitHint,
  getContentLimits,
} from '@/features/system';

export type AdminProfileTab = 'profile' | 'password' | 'sessions';

export interface AdminProfileFormState {
  fullName: string;
  phoneNumber: string;
  workplace: string;
  bio: string;
}

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function buildFormState(source: {
  fullName?: string | null;
  phoneNumber?: string | null;
  workplace?: string | null;
  bio?: string | null;
} | null): AdminProfileFormState {
  return {
    fullName: source?.fullName?.trim() ?? '',
    phoneNumber: source?.phoneNumber?.trim() ?? '',
    workplace: source?.workplace?.trim() ?? '',
    bio: source?.bio?.trim() ?? '',
  };
}

export function useAdminProfileController() {
  const authUser = useAuthStore((s) => s.user);
  const profileQuery = useProfilePageQuery('me');
  const updateProfileMutation = useUpdateExtendedProfileMutation();
  const uploadAvatarMutation = useUploadProfileImageMutation();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hydratedProfileIdRef = useRef<string | null>(null);

  const profile = profileQuery.data ?? null;
  const effectiveUser = profile ?? authUser;

  const [activeTab, setActiveTab] = useState<AdminProfileTab>('profile');
  const [formData, setFormData] = useState<AdminProfileFormState>(() =>
    buildFormState(effectiveUser),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);

  const baselineForm = useMemo(
    () => buildFormState(profile ?? authUser),
    [profile, authUser],
  );

  useEffect(() => {
    if (!profile) return;
    if (hydratedProfileIdRef.current !== profile.id) {
      hydratedProfileIdRef.current = profile.id;
      setFormData(buildFormState(profile));
      setFieldErrors({});
    }
  }, [profile]);

  const isDirty = useMemo(
    () =>
      formData.fullName.trim() !== baselineForm.fullName ||
      formData.phoneNumber.trim() !== baselineForm.phoneNumber ||
      formData.workplace.trim() !== baselineForm.workplace ||
      formData.bio.trim() !== baselineForm.bio,
    [formData, baselineForm],
  );

  const isSuperAdmin = effectiveUser?.role === 'SUPER_ADMIN';
  const roleLabel = isSuperAdmin ? 'Quản trị cấp cao' : 'Quản trị viên';
  const permissionsSummary = useMemo(
    () =>
      isSuperAdmin
        ? [
            'Quản lý toàn bộ người dùng, bài viết, nhóm, hỗ trợ và tin nhắn hệ thống.',
            'Được phép tạo mới, khóa, mở khóa và xóa mềm tài khoản Quản trị viên.',
            'Được phép gắn/gỡ vi phạm ảnh đại diện và ảnh bìa của Quản trị viên.',
            'Tài khoản Quản trị cấp cao được bảo vệ khỏi thao tác khóa hoặc xóa từ giao diện.',
          ]
        : [
            'Quản lý tài khoản thành viên, kiểm duyệt bài viết, nhóm và xử lý hỗ trợ.',
            'Chỉ có thể tạo mới tài khoản Người dùng (không thể tạo Quản trị viên).',
            'Không thể khóa, mở khóa, xóa hoặc gắn vi phạm hồ sơ của Quản trị viên / Quản trị cấp cao.',
            'Email đăng nhập và vai trò hệ thống được khóa chỉ đọc để đảm bảo an toàn.',
          ],
    [isSuperAdmin],
  );

  const buildPreservedPayload = (overrides: {
    fullName?: string;
    phoneNumber?: string | null;
    workplace?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
  }) => ({
    fullName: overrides.fullName ?? (effectiveUser?.fullName?.trim() || ''),
    phoneNumber:
      overrides.phoneNumber !== undefined
        ? overrides.phoneNumber
        : (effectiveUser?.phoneNumber ?? null),
    workplace:
      overrides.workplace !== undefined
        ? overrides.workplace
        : (effectiveUser?.workplace ?? null),
    bio: overrides.bio !== undefined ? overrides.bio : (effectiveUser?.bio ?? null),
    location: effectiveUser?.location ?? null,
    hometown: effectiveUser?.hometown ?? null,
    education: effectiveUser?.education ?? null,
    website: effectiveUser?.website ?? null,
    avatarUrl:
      overrides.avatarUrl !== undefined
        ? overrides.avatarUrl
        : (effectiveUser?.avatarUrl ?? null),
    coverUrl: effectiveUser?.coverUrl ?? null,
  });

  const handleFieldChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleResetForm = () => {
    setFormData(baselineForm);
    setFieldErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = updateExtendedProfileSchema.safeParse({
      fullName: formData.fullName,
      phoneNumber: formData.phoneNumber,
      workplace: formData.workplace,
      bio: formData.bio,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      const updated = await updateProfileMutation.mutateAsync(
        buildPreservedPayload({
          fullName: parsed.data.fullName,
          phoneNumber: parsed.data.phoneNumber ? parsed.data.phoneNumber : null,
          workplace: parsed.data.workplace ? parsed.data.workplace : null,
          bio: parsed.data.bio ? parsed.data.bio : null,
        }),
      );
      setFormData(buildFormState(updated));
      toast.success('Đã cập nhật hồ sơ cá nhân thành công.');
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Không thể cập nhật hồ sơ lúc này. Vui lòng thử lại.',
      );
    }
  };

  const handleTriggerAvatarUpload = () => {
    if (isUpdatingAvatar || uploadAvatarMutation.isPending) return;
    setAvatarError(null);
    fileInputRef.current?.click();
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type)) {
      setAvatarError('Chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF.');
      return;
    }
    if (exceedsSizeLimit(file, 'profileImageMaxSizeMb')) {
      setAvatarError(`Dung lượng ảnh đại diện ${formatSizeLimitHint(getContentLimits().profileImageMaxSizeMb)}.`);
      return;
    }

    setAvatarError(null);
    setIsUpdatingAvatar(true);
    try {
      const uploadedUrl = await uploadAvatarMutation.mutateAsync(file);
      await updateProfileMutation.mutateAsync(
        buildPreservedPayload({ avatarUrl: uploadedUrl }),
      );
      toast.success('Đã cập nhật ảnh đại diện.');
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể tải lên ảnh đại diện lúc này.';
      setAvatarError(message);
      toast.error(message);
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!effectiveUser?.avatarUrl || isUpdatingAvatar || uploadAvatarMutation.isPending) {
      return;
    }

    setAvatarError(null);
    setIsUpdatingAvatar(true);
    try {
      await updateProfileMutation.mutateAsync(
        buildPreservedPayload({ avatarUrl: null }),
      );
      toast.success('Đã gỡ ảnh đại diện.');
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Không thể gỡ ảnh đại diện lúc này.';
      setAvatarError(message);
      toast.error(message);
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  const handleRetry = () => {
    void profileQuery.refetch();
  };

  const displayName =
    effectiveUser?.fullName?.trim() || effectiveUser?.email || 'Quản trị viên';
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'Q';

  return {
    activeTab,
    setActiveTab,
    user: effectiveUser,
    displayName,
    avatarUrl: effectiveUser?.avatarUrl ?? null,
    avatarInitial,
    email: effectiveUser?.email ?? '',
    createdAt: effectiveUser?.createdAt ?? '',
    isSuperAdmin,
    roleLabel,
    permissionsSummary,
    isLoading: profileQuery.isLoading && !effectiveUser,
    isError: profileQuery.isError && !effectiveUser,
    formData,
    fieldErrors,
    isDirty,
    isSaving: updateProfileMutation.isPending && !isUpdatingAvatar,
    isUploadingAvatar: isUpdatingAvatar || uploadAvatarMutation.isPending,
    avatarError,
    fileInputRef,
    handleFieldChange,
    handleResetForm,
    handleSubmit,
    handleTriggerAvatarUpload,
    handleAvatarFileChange,
    handleRemoveAvatar,
    handleRetry,
  };
}

export type AdminProfileController = ReturnType<typeof useAdminProfileController>;
