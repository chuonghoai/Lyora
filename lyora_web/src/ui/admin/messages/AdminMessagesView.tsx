import React from 'react';
import { Button, EmptyState } from '@/core';
import {
  AiChatWorkspace,
  AiConversationInfoPanel,
} from '@/ui/shared/ai-chat';
import { ChatForwardMessageModal } from '@/ui/shared/ChatForwardMessageModal';
import {
  CloseIcon,
  MessageSquareIcon,
  SupportHeadsetIcon,
  TrashIcon,
} from '../components/AdminIcons';
import { AdminDialog } from '../posts/AdminDialog';
import { AdminSearchPickerModal } from '../support/AdminSearchPickerModal';
import { AdminConversationDetailPanel } from './AdminConversationDetailPanel';
import { AdminConversationSidebar } from './AdminConversationSidebar';
import { AdminConversationWorkspace } from './AdminConversationWorkspace';
import { CreateAdminGroupModal } from './CreateAdminGroupModal';
import { RenameAdminGroupModal } from './RenameAdminGroupModal';
import { TransferAdminGroupOwnerModal } from './TransferAdminGroupOwnerModal';
import { useAdminMessagesController } from './admin-messages.controller';

export const AdminMessagesView: React.FC = () => {
  const ctrl = useAdminMessagesController();

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-background">
      {/* 1. Left Conversation Sidebar */}
      <div
        className={`${
          ctrl.mobileView === 'detail' ? 'hidden md:flex' : 'flex'
        } h-full w-full md:w-80 shrink-0`}
      >
        <AdminConversationSidebar
          activeTab={ctrl.activeTab}
          searchQuery={ctrl.searchQuery}
          conversations={ctrl.conversations}
          selectedConversationId={ctrl.selectedConversationId}
          currentUserId={ctrl.currentUserId}
          isLoading={ctrl.isLoadingConversations}
          isError={ctrl.isConversationsError}
          unreadSummary={ctrl.unreadSummary}
          onSelectTab={ctrl.handleSelectTab}
          onPrefetchTab={ctrl.handlePrefetchTab}
          onSearchChange={ctrl.handleSearchChange}
          onSelectConversation={ctrl.handleSelectConversation}
          onPrefetchConversation={ctrl.handlePrefetchConversation}
          onRetry={ctrl.handleRetryConversations}
          onOpenDirectAdminModal={ctrl.handleOpenDirectAdminModal}
          onOpenCreateGroupModal={ctrl.handleOpenCreateGroupModal}
          aiConversation={ctrl.aiChat.conversation}
          isAiSelected={ctrl.isAiChannelSelected}
          onSelectAi={ctrl.handleSelectAiChannel}
          onPrefetchAi={ctrl.handlePrefetchAiChannel}
        />
      </div>

      {/* 2. Center Chat Workspace */}
      <div
        className={`${
          ctrl.mobileView === 'list' ? 'hidden md:flex' : 'flex'
        } h-full flex-1 min-w-0`}
      >
        {ctrl.isAiChannelSelected ? (
          <AiChatWorkspace
            chat={ctrl.aiChat}
            roleVariant="ADMIN"
            isInfoPanelOpen={ctrl.isDetailPanelOpen}
            onToggleInfoPanel={ctrl.handleToggleDetailPanel}
            onBackToList={ctrl.handleBackToList}
            onOpenPost={ctrl.handleOpenPostFromMessage}
            onForwardMessage={ctrl.handleOpenForwardModal}
          />
        ) : ctrl.selectedConversationId || ctrl.draftDirectAdmin || ctrl.isLoadingDraftAdmin ? (
          <AdminConversationWorkspace controller={ctrl} />
        ) : (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 p-6">
            <Button
              type="button"
              variant="outline"
              onClick={ctrl.handleBackToList}
              aria-label="Quay lại danh sách hội thoại"
              className="md:hidden self-start"
            >
              Quay lại danh sách hội thoại
            </Button>
            <EmptyState
              icon={<MessageSquareIcon className="w-6 h-6" />}
              title="Chọn một cuộc hội thoại để bắt đầu"
              description={
                ctrl.activeTab === 'CLIENT'
                  ? 'Chọn hội thoại người dùng ở danh sách bên trái hoặc mở từ trang Hỗ trợ người dùng.'
                  : 'Chọn hội thoại Admin bên trái, nhắn tin 1-1 hoặc tạo nhóm trao đổi nội bộ giữa các quản trị viên.'
              }
              action={
                ctrl.activeTab === 'CLIENT'
                  ? {
                      label: 'Xem yêu cầu hỗ trợ',
                      onClick: ctrl.handleNavigateSupportPage,
                      variant: 'outline',
                    }
                  : {
                      label: 'Tạo nhóm Admin',
                      onClick: ctrl.handleOpenCreateGroupModal,
                      variant: 'primary',
                    }
              }
              secondaryAction={
                ctrl.activeTab === 'ADMIN'
                  ? {
                      label: 'Nhắn tin Admin 1-1',
                      onClick: ctrl.handleOpenDirectAdminModal,
                      variant: 'outline',
                    }
                  : undefined
              }
            />
          </div>
        )}
      </div>

      {/* 3. Right Conversation Detail Drawer */}
      {ctrl.isDetailPanelOpen &&
        (ctrl.selectedConversationId || ctrl.isAiChannelSelected) && (
          <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 lg:static lg:z-auto lg:w-[360px] xl:w-[400px] shrink-0 shadow-lg lg:shadow-none bg-card">
            {ctrl.isAiChannelSelected ? (
              <AiConversationInfoPanel
                chat={ctrl.aiChat}
                roleVariant="ADMIN"
                onClose={ctrl.handleCloseDetailPanel}
                onOpenPost={ctrl.handleOpenPostFromMessage}
              />
            ) : (
              <AdminConversationDetailPanel controller={ctrl} />
            )}
          </div>
        )}

      {ctrl.isAiChannelSelected && (
        <ChatForwardMessageModal
          isOpen={Boolean(ctrl.forwardingMessage)}
          message={ctrl.forwardingMessage}
          targets={ctrl.forwardTargets}
          extraTargets={ctrl.extraForwardTargets}
          extraSectionTitle="Quản trị viên chưa có hội thoại"
          searchValue={ctrl.forwardSearch}
          onSearchChange={ctrl.handleForwardSearchChange}
          isLoadingExtra={ctrl.isLoadingExtraForwardTargets}
          onClose={ctrl.handleCloseForwardModal}
          onForwardToTarget={ctrl.handleForwardMessageToTarget}
        />
      )}

      {/* Modals */}
      <AdminSearchPickerModal
        mode={ctrl.pickerMode}
        searchQuery={ctrl.pickerSearchQuery}
        admins={ctrl.pickerAdmins}
        isLoading={ctrl.isSearchingPickerAdmins}
        isError={ctrl.isPickerAdminsError}
        pickingAdminId={ctrl.pickingAdminId}
        isSubmitting={ctrl.isSubmittingPicker}
        onSearchChange={ctrl.handlePickerSearchChange}
        onClearSearch={ctrl.handleClearPickerSearch}
        onRetry={ctrl.handleRetryPickerAdmins}
        onSelectAdmin={(admin) => void ctrl.handleConfirmPickAdmin(admin)}
        onClose={ctrl.handleClosePickerModal}
      />

      <CreateAdminGroupModal
        isOpen={ctrl.isCreateGroupModalOpen}
        subject={ctrl.groupSubject}
        selectedMemberIds={ctrl.groupMemberIds}
        searchQuery={ctrl.groupAdminSearch}
        admins={ctrl.groupCandidateAdmins}
        isLoadingAdmins={ctrl.isLoadingGroupAdmins}
        isAdminsError={ctrl.isGroupAdminsError}
        errorMessage={ctrl.createGroupError}
        isSubmitting={ctrl.isCreatingGroup}
        onSubjectChange={ctrl.handleGroupSubjectChange}
        onSearchChange={ctrl.handleGroupAdminSearchChange}
        onToggleMember={ctrl.handleToggleGroupMember}
        onRetryAdmins={ctrl.handleRetryGroupAdmins}
        onSubmit={(e) => void ctrl.handleSubmitCreateGroup(e)}
        onClose={ctrl.handleCloseCreateGroupModal}
      />

      <RenameAdminGroupModal
        isOpen={ctrl.isRenameGroupModalOpen}
        subject={ctrl.renameSubject}
        avatarPreviewUrl={ctrl.avatarPreviewUrl}
        errorMessage={ctrl.renameError}
        isSubmitting={ctrl.isRenamingGroup}
        onSubjectChange={ctrl.handleRenameSubjectChange}
        onSelectAvatarFile={ctrl.handleSelectGroupAvatarFile}
        onRemoveAvatar={ctrl.handleRemoveGroupAvatar}
        onSubmit={(e) => void ctrl.handleSubmitRenameGroup(e)}
        onClose={ctrl.handleCloseRenameGroupModal}
      />

      <TransferAdminGroupOwnerModal
        isOpen={ctrl.isTransferOwnerModalOpen}
        members={ctrl.eligibleTransferMembers}
        selectedAdminId={ctrl.transferTargetAdminId}
        isSubmitting={ctrl.isTransferringOwner}
        onSelectAdmin={ctrl.handleSelectTransferTarget}
        onConfirm={() => void ctrl.handleConfirmTransferOwner()}
        onClose={ctrl.handleCloseTransferOwnerModal}
      />

      {/* Confirm Remove Collaborator / Group Member */}
      <AdminDialog
        open={Boolean(ctrl.pendingRemoveMember)}
        onClose={ctrl.handleCancelRemoveMember}
        labelledBy="admin-messages-remove-member-title"
        maxWidthClassName="max-w-md"
        disableDismiss={ctrl.isRemovingMember}
      >
        <div className="rounded-2xl bg-card overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2
              id="admin-messages-remove-member-title"
              className="text-base font-semibold text-foreground"
            >
              Xóa quản trị viên khỏi hội thoại
            </h2>
            <button
              type="button"
              disabled={ctrl.isRemovingMember}
              onClick={ctrl.handleCancelRemoveMember}
              aria-label="Đóng hộp thoại xác nhận"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </header>

          <div className="p-5 space-y-2">
            <p className="text-sm text-foreground leading-relaxed">
              Bạn có chắc chắn muốn xóa{' '}
              <strong>
                {ctrl.pendingRemoveMember?.user?.fullName || 'quản trị viên này'}
              </strong>{' '}
              khỏi cuộc hội thoại này không?
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Thành viên bị xóa sẽ không còn quyền theo dõi hoặc nhắn tin trong hội thoại này.
            </p>
          </div>

          <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40">
            <Button
              type="button"
              variant="outline"
              disabled={ctrl.isRemovingMember}
              onClick={ctrl.handleCancelRemoveMember}
              className="h-9 px-3.5 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={ctrl.isRemovingMember}
              onClick={() => void ctrl.handleConfirmRemoveMember()}
              className="h-9 px-3.5 text-xs"
            >
              Xác nhận xóa
            </Button>
          </footer>
        </div>
      </AdminDialog>

      {/* Confirm Leave Admin Group */}
      <AdminDialog
        open={ctrl.isLeaveGroupConfirmOpen}
        onClose={ctrl.handleCancelLeaveGroupConfirm}
        labelledBy="admin-messages-leave-group-title"
        maxWidthClassName="max-w-md"
        disableDismiss={ctrl.isLeavingGroup}
      >
        <div className="rounded-2xl bg-card overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <SupportHeadsetIcon className="w-4 h-4 text-primary" />
              <h2
                id="admin-messages-leave-group-title"
                className="text-base font-semibold text-foreground"
              >
                Rời khỏi nhóm quản trị
              </h2>
            </div>
            <button
              type="button"
              disabled={ctrl.isLeavingGroup}
              onClick={ctrl.handleCancelLeaveGroupConfirm}
              aria-label="Đóng hộp thoại xác nhận"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </header>

          <div className="p-5 space-y-2">
            <p className="text-sm text-foreground leading-relaxed">
              Bạn có chắc chắn muốn rời khỏi nhóm quản trị này không?
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Nếu bạn đang là phụ trách chính, quyền phụ trách sẽ được tự động chuyển cho thành viên quản trị kế tiếp trong nhóm.
            </p>
          </div>

          <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40">
            <Button
              type="button"
              variant="outline"
              disabled={ctrl.isLeavingGroup}
              onClick={ctrl.handleCancelLeaveGroupConfirm}
              className="h-9 px-3.5 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={ctrl.isLeavingGroup}
              onClick={() => void ctrl.handleConfirmLeaveGroup()}
              className="h-9 px-3.5 text-xs"
            >
              Rời nhóm
            </Button>
          </footer>
        </div>
      </AdminDialog>

      {/* Confirm Dissolve Admin Group */}
      <AdminDialog
        open={ctrl.isDissolveGroupConfirmOpen}
        onClose={ctrl.handleCancelDissolveGroupConfirm}
        labelledBy="admin-messages-dissolve-group-title"
        maxWidthClassName="max-w-md"
        disableDismiss={ctrl.isDissolvingGroup}
      >
        <div className="rounded-2xl bg-card overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <TrashIcon className="w-4 h-4 text-error" />
              <h2
                id="admin-messages-dissolve-group-title"
                className="text-base font-semibold text-foreground"
              >
                Xóa nhóm quản trị
              </h2>
            </div>
            <button
              type="button"
              disabled={ctrl.isDissolvingGroup}
              onClick={ctrl.handleCancelDissolveGroupConfirm}
              aria-label="Đóng hộp thoại xác nhận xóa nhóm"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted hover:bg-background hover:text-foreground cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </header>

          <div className="p-5 space-y-2">
            <p className="text-sm text-foreground leading-relaxed">
              Bạn có chắc chắn muốn xóa nhóm{' '}
              <strong>
                {ctrl.activeConversation?.subject || 'quản trị này'}
              </strong>{' '}
              không?
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Toàn bộ thành viên sẽ không còn thấy nhóm này trong danh sách hội thoại và hành động này không thể hoàn tác.
            </p>
          </div>

          <footer className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-background/40">
            <Button
              type="button"
              variant="outline"
              disabled={ctrl.isDissolvingGroup}
              onClick={ctrl.handleCancelDissolveGroupConfirm}
              className="h-9 px-3.5 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={ctrl.isDissolvingGroup}
              onClick={() => void ctrl.handleConfirmDissolveGroup()}
              className="h-9 px-3.5 text-xs"
            >
              Xác nhận xóa nhóm
            </Button>
          </footer>
        </div>
      </AdminDialog>
    </div>
  );
};

export default AdminMessagesView;
