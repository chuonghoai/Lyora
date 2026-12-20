import React from 'react';
import { ConfirmModal } from '@/core';
import type { BlockUserFlowController } from './useBlockUserFlowController';

export interface BlockUserFlowModalsProps {
  controller: BlockUserFlowController;
}

export const BlockUserFlowModals: React.FC<BlockUserFlowModalsProps> = ({
  controller,
}) => {
  return (
    <>
      {/* Bước 1: Modal xác nhận chặn người dùng */}
      <ConfirmModal
        isOpen={Boolean(controller.blockTarget)}
        title={
          controller.blockTarget
            ? `Chặn ${controller.blockTarget.fullName}?`
            : 'Chặn người dùng'
        }
        description={
          controller.blockTarget
            ? `Khi chặn ${controller.blockTarget.fullName}, toàn bộ bài viết giữa hai người sẽ được ẩn đi và họ sẽ không thể nhắn tin trực tiếp cho bạn. Bạn có thể bỏ chặn bất cứ lúc nào trong phần Cài đặt.`
            : ''
        }
        confirmLabel="Chặn người dùng"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={controller.isBlocking}
        onConfirm={() => void controller.handleConfirmBlockUser()}
        onCancel={controller.handleCancelBlockUser}
      />

      {/* Bước 2: Sau khi đã chặn thành công -> hỏi có muốn hủy kết bạn không (nếu đang là bạn bè) */}
      <ConfirmModal
        isOpen={Boolean(controller.unfriendAfterBlockTarget)}
        title={
          controller.unfriendAfterBlockTarget
            ? `Bạn có muốn hủy kết bạn với ${controller.unfriendAfterBlockTarget.fullName}?`
            : 'Hủy kết bạn sau khi chặn?'
        }
        description={
          controller.unfriendAfterBlockTarget
            ? `Bạn đã chặn ${controller.unfriendAfterBlockTarget.fullName}. Hai bạn hiện vẫn đang trong danh sách bạn bè — bạn có muốn hủy kết bạn luôn không?`
            : ''
        }
        confirmLabel="Hủy kết bạn"
        cancelLabel="Giữ kết bạn"
        variant="danger"
        isLoading={controller.isUnfriendingAfterBlock}
        onConfirm={() => void controller.handleConfirmUnfriendAfterBlock()}
        onCancel={controller.handleKeepFriendAfterBlock}
      />

      {/* Modal xác nhận bỏ chặn */}
      <ConfirmModal
        isOpen={Boolean(controller.unblockTarget)}
        title={
          controller.unblockTarget
            ? `Bỏ chặn ${controller.unblockTarget.fullName}?`
            : 'Xác nhận bỏ chặn'
        }
        description={
          controller.unblockTarget
            ? `Sau khi bỏ chặn, hai bạn sẽ có thể xem lại bài viết và nhắn tin trực tiếp với nhau theo quyền riêng tư hiện có.`
            : ''
        }
        confirmLabel="Bỏ chặn"
        cancelLabel="Hủy"
        variant="primary"
        isLoading={controller.isUnblocking}
        onConfirm={() => void controller.handleConfirmUnblockUser()}
        onCancel={controller.handleCancelUnblockUser}
      />
    </>
  );
};
