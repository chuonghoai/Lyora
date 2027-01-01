import React, { useState } from 'react';
import { AppImage, Button, ConfirmModal, ErrorState, LoadingSpinner, toast, isApiError } from '@/core';
import {
  useApproveJoinRequestMutation,
  useBanGroupMemberMutation,
  useConversationJoinRequestsQuery,
  useGroupBansQuery,
  useRejectJoinRequestMutation,
  useUnbanGroupMemberMutation,
  useUpdateGroupSettingsMutation,
  type ConversationDetail,
} from '@/features/conversations';
import { BanIcon, CloseIcon, UsersIcon } from './ConversationIcons';

export interface GroupChatSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: ConversationDetail | null;
  currentUserId?: string;
}

type SettingsTab = 'general' | 'bans';

export const GroupChatSettingsModal: React.FC<GroupChatSettingsModalProps> = ({
  isOpen,
  onClose,
  conversation,
  currentUserId,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [banTarget, setBanTarget] = useState<{ id: string; fullName: string } | null>(null);
  const [isPickingBanMember, setIsPickingBanMember] = useState(false);

  const conversationId = conversation?.id ?? null;
  const bansQuery = useGroupBansQuery(conversationId, {
    enabled: isOpen && Boolean(conversationId) && activeTab === 'bans',
  });
  const joinRequestsQuery = useConversationJoinRequestsQuery(conversationId, {
    enabled: isOpen && Boolean(conversationId) && activeTab === 'general',
  });

  const updateSettingsMutation = useUpdateGroupSettingsMutation();
  const approveMutation = useApproveJoinRequestMutation();
  const rejectMutation = useRejectJoinRequestMutation();
  const banMutation = useBanGroupMemberMutation();
  const unbanMutation = useUnbanGroupMemberMutation();

  if (!isOpen || !conversation) return null;

  const bannableMembers = (conversation.members ?? []).filter(
    (m) => m.userId !== currentUserId && m.role !== 'OWNER',
  );

  const handleToggleRequireApproval = async () => {
    try {
      const next = !conversation.requireJoinApproval;
      await updateSettingsMutation.mutateAsync({
        conversationId: conversation.id,
        requireJoinApproval: next,
      });
      toast.success(
        next
          ? 'Đã bật phê duyệt trước khi vào nhóm'
          : 'Đã tắt phê duyệt trước khi vào nhóm',
      );
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể cập nhật cài đặt nhóm');
    }
  };

  const handleApproveRequest = async (requestId: string, fullName: string) => {
    try {
      const res = await approveMutation.mutateAsync({
        conversationId: conversation.id,
        requestId,
      });
      if (res.status === 'PENDING_USER_CONSENT') {
        toast.info(
          `Đã duyệt yêu cầu. Đang chờ ${fullName} xác nhận vì có người đã chặn trong nhóm.`,
        );
      } else {
        toast.success(`Đã thêm ${fullName} vào nhóm.`);
      }
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể phê duyệt yêu cầu');
    }
  };

  const handleRejectRequest = async (requestId: string, fullName: string) => {
    try {
      await rejectMutation.mutateAsync({
        conversationId: conversation.id,
        requestId,
      });
      toast.info(`Đã từ chối yêu cầu của ${fullName}.`);
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể từ chối yêu cầu');
    }
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    try {
      await banMutation.mutateAsync({
        conversationId: conversation.id,
        userId: banTarget.id,
      });
      toast.success(`Đã mời ${banTarget.fullName} ra khỏi nhóm và cấm vĩnh viễn.`);
      setBanTarget(null);
      setIsPickingBanMember(false);
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể cấm thành viên');
    }
  };

  const handleUnban = async (userId: string, fullName: string) => {
    try {
      await unbanMutation.mutateAsync({
        conversationId: conversation.id,
        userId,
      });
      toast.success(`Đã gỡ cấm cho ${fullName}.`);
    } catch (err) {
      toast.error(isApiError(err) ? err.message : 'Không thể gỡ cấm thành viên');
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cài đặt nhóm trò chuyện"
        className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="flex h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h3 className="text-base font-bold text-foreground">
              Cài đặt nhóm
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cài đặt nhóm"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-1 flex-col sm:flex-row min-h-0">
            {/* Sidebar trái */}
            <aside className="flex sm:w-52 shrink-0 flex-row sm:flex-col gap-1 border-b sm:border-b-0 sm:border-r border-border bg-background/50 p-3">
              <button
                type="button"
                onClick={() => setActiveTab('general')}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-left transition-colors cursor-pointer ${
                  activeTab === 'general'
                    ? 'bg-secondary text-primary-active'
                    : 'text-muted hover:bg-card hover:text-foreground'
                }`}
              >
                <UsersIcon className="h-4 w-4 shrink-0" />
                <span>Cài đặt nhóm</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bans')}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-left transition-colors cursor-pointer ${
                  activeTab === 'bans'
                    ? 'bg-secondary text-primary-active'
                    : 'text-muted hover:bg-card hover:text-foreground'
                }`}
              >
                <BanIcon className="h-4 w-4 shrink-0" />
                <span>Cấm vĩnh viễn</span>
              </button>
            </aside>

            {/* Nội dung */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
              {activeTab === 'general' ? (
                <>
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background/60 p-4">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Phê duyệt trước khi vào nhóm
                      </p>
                      <p className="text-xs text-muted">
                        Khi bật, thành viên mới do người khác mời cần Trưởng nhóm phê duyệt mới có thể tham gia.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(conversation.requireJoinApproval)}
                      disabled={updateSettingsMutation.isPending}
                      onClick={() => void handleToggleRequireApproval()}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                        conversation.requireJoinApproval ? 'bg-primary' : 'bg-border'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                          conversation.requireJoinApproval ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Yêu cầu chờ phê duyệt ({joinRequestsQuery.data?.length ?? 0})
                    </h4>
                    {joinRequestsQuery.isLoading ? (
                      <div className="flex items-center justify-center py-6">
                        <LoadingSpinner size="sm" />
                      </div>
                    ) : joinRequestsQuery.isError ? (
                      <ErrorState
                        title="Không thể tải yêu cầu tham gia"
                        description="Đã xảy ra lỗi khi tải danh sách yêu cầu chờ phê duyệt."
                        onRetry={() => void joinRequestsQuery.refetch()}
                      />
                    ) : !joinRequestsQuery.data?.length ? (
                      <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-center text-xs text-muted">
                        Chưa có yêu cầu tham gia nào đang chờ phê duyệt.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {joinRequestsQuery.data.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {req.targetUser.avatarUrl ? (
                                <AppImage
                                  src={req.targetUser.avatarUrl}
                                  alt={req.targetUser.fullName}
                                  rounded
                                  className="h-9 w-9 border border-border"
                                />
                              ) : (
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">
                                  {req.targetUser.fullName.charAt(0).toUpperCase()}
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {req.targetUser.fullName}
                                </p>
                                <p className="truncate text-[11px] text-muted">
                                  Được mời bởi {req.invitedByName}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                type="button"
                                variant="primary"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={() =>
                                  void handleApproveRequest(req.id, req.targetUser.fullName)
                                }
                                className="h-7 px-2.5 text-[11px]"
                              >
                                Phê duyệt
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={() =>
                                  void handleRejectRequest(req.id, req.targetUser.fullName)
                                }
                                className="h-7 px-2.5 text-[11px]"
                              >
                                Từ chối
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        Danh sách cấm vĩnh viễn
                      </h4>
                      <p className="text-xs text-muted">
                        Người bị cấm sẽ bị mời ra khỏi nhóm và không thể được mời lại cho tới khi gỡ cấm.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsPickingBanMember((prev) => !prev)}
                      className="h-8 shrink-0 px-3 text-xs"
                    >
                      {isPickingBanMember ? 'Đóng' : 'Cấm người mới'}
                    </Button>
                  </div>

                  {isPickingBanMember && (
                    <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        Chọn thành viên cần cấm vĩnh viễn:
                      </p>
                      {bannableMembers.length === 0 ? (
                        <p className="text-xs text-muted">Không có thành viên nào khác trong nhóm.</p>
                      ) : (
                        <div className="max-h-40 overflow-y-auto space-y-1.5">
                          {bannableMembers.map((m) => (
                            <div
                              key={m.userId}
                              className="flex items-center justify-between gap-2 rounded-lg bg-card p-2 border border-border/60"
                            >
                              <span className="truncate text-xs font-medium text-foreground">
                                {m.user.fullName}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                  setBanTarget({ id: m.userId, fullName: m.user.fullName })
                                }
                                className="h-7 px-2.5 text-[11px] text-error border-error/30 hover:bg-error/10"
                              >
                                Cấm
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {bansQuery.isLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : bansQuery.isError ? (
                    <ErrorState
                      title="Không thể tải danh sách cấm"
                      description="Đã xảy ra lỗi khi tải danh sách thành viên bị cấm."
                      onRetry={() => void bansQuery.refetch()}
                    />
                  ) : !bansQuery.data?.length ? (
                    <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-center text-xs text-muted">
                      Chưa có ai trong danh sách cấm vĩnh viễn.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bansQuery.data.map((ban) => (
                        <div
                          key={ban.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {ban.user.avatarUrl ? (
                              <AppImage
                                src={ban.user.avatarUrl}
                                alt={ban.user.fullName}
                                rounded
                                className="h-9 w-9 border border-border"
                              />
                            ) : (
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">
                                {ban.user.fullName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {ban.user.fullName}
                              </p>
                              <p className="text-[11px] text-muted">
                                Đã cấm vĩnh viễn
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={unbanMutation.isPending}
                            onClick={() => void handleUnban(ban.userId, ban.user.fullName)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            Gỡ cấm
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(banTarget)}
        title="Xác nhận cấm vĩnh viễn"
        description={`Xác nhận mời ${banTarget?.fullName ?? 'thành viên'} ra khỏi nhóm và cấm vĩnh viễn quyền truy cập lại vào nhóm?`}
        confirmLabel="Xác nhận cấm"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={banMutation.isPending}
        onConfirm={() => void handleConfirmBan()}
        onCancel={() => setBanTarget(null)}
      />
    </>
  );
};
