import { useCallback, useState } from 'react';
import { isApiError, toast } from '@/core';
import {
  useBlockUserMutation,
  useUnblockUserMutation,
  type BlockActionResult,
} from '@/features/blocks';
import { useUnfriendMutation } from '@/features/friends';

export interface BlockUserTarget {
  id: string;
  fullName: string;
}

export interface UseBlockUserFlowOptions {
  onBlocked?: (result: BlockActionResult) => void;
  onUnblocked?: (target: BlockUserTarget) => void;
  onUnfriendedAfterBlock?: (target: BlockUserTarget) => void;
}

function getActionErrorMessage(error: unknown, fallback: string): string {
  if (isApiError(error)) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export function useBlockUserFlowController(
  options?: UseBlockUserFlowOptions,
) {
  const [blockTarget, setBlockTarget] = useState<BlockUserTarget | null>(null);
  const [unfriendAfterBlockTarget, setUnfriendAfterBlockTarget] =
    useState<BlockUserTarget | null>(null);
  const [unblockTarget, setUnblockTarget] = useState<BlockUserTarget | null>(
    null,
  );

  const blockMutation = useBlockUserMutation();
  const unblockMutation = useUnblockUserMutation();
  const unfriendMutation = useUnfriendMutation();

  const handleRequestBlockUser = useCallback((target: BlockUserTarget) => {
    setBlockTarget(target);
  }, []);

  const handleCancelBlockUser = useCallback(() => {
    if (blockMutation.isPending) return;
    setBlockTarget(null);
  }, [blockMutation.isPending]);

  const handleConfirmBlockUser = useCallback(async () => {
    if (!blockTarget || blockMutation.isPending) return;
    const target = blockTarget;
    try {
      const result = await blockMutation.mutateAsync(target.id);
      setBlockTarget(null);
      options?.onBlocked?.(result);

      if (result.isFriend) {
        setUnfriendAfterBlockTarget(target);
      } else {
        toast.info(`Đã chặn ${target.fullName}.`);
      }
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          'Không thể chặn người dùng lúc này. Vui lòng thử lại.',
        ),
      );
    }
  }, [blockMutation, blockTarget, options]);

  const handleKeepFriendAfterBlock = useCallback(() => {
    if (unfriendMutation.isPending) return;
    const target = unfriendAfterBlockTarget;
    setUnfriendAfterBlockTarget(null);
    if (target) {
      toast.info(`Đã chặn ${target.fullName} và giữ trạng thái bạn bè.`);
    }
  }, [unfriendAfterBlockTarget, unfriendMutation.isPending]);

  const handleConfirmUnfriendAfterBlock = useCallback(async () => {
    if (!unfriendAfterBlockTarget || unfriendMutation.isPending) return;
    const target = unfriendAfterBlockTarget;
    try {
      await unfriendMutation.mutateAsync(target.id);
      setUnfriendAfterBlockTarget(null);
      toast.info(`Đã chặn và hủy kết bạn với ${target.fullName}.`);
      options?.onUnfriendedAfterBlock?.(target);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          'Đã chặn nhưng không thể hủy kết bạn lúc này.',
        ),
      );
    }
  }, [options, unfriendAfterBlockTarget, unfriendMutation]);

  const handleRequestUnblockUser = useCallback((target: BlockUserTarget) => {
    setUnblockTarget(target);
  }, []);

  const handleCancelUnblockUser = useCallback(() => {
    if (unblockMutation.isPending) return;
    setUnblockTarget(null);
  }, [unblockMutation.isPending]);

  const handleConfirmUnblockUser = useCallback(async () => {
    if (!unblockTarget || unblockMutation.isPending) return;
    const target = unblockTarget;
    try {
      await unblockMutation.mutateAsync(target.id);
      setUnblockTarget(null);
      toast.success(`Đã bỏ chặn ${target.fullName}.`);
      options?.onUnblocked?.(target);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          'Không thể bỏ chặn người dùng lúc này. Vui lòng thử lại.',
        ),
      );
    }
  }, [options, unblockMutation, unblockTarget]);

  const resetBlockModals = useCallback(() => {
    setBlockTarget(null);
    setUnfriendAfterBlockTarget(null);
    setUnblockTarget(null);
  }, []);

  return {
    blockTarget,
    unfriendAfterBlockTarget,
    unblockTarget,
    isBlocking: blockMutation.isPending,
    isUnblocking: unblockMutation.isPending,
    isUnfriendingAfterBlock: unfriendMutation.isPending,
    hasOpenModal: Boolean(
      blockTarget || unfriendAfterBlockTarget || unblockTarget,
    ),
    handleRequestBlockUser,
    handleCancelBlockUser,
    handleConfirmBlockUser,
    handleKeepFriendAfterBlock,
    handleConfirmUnfriendAfterBlock,
    handleRequestUnblockUser,
    handleCancelUnblockUser,
    handleConfirmUnblockUser,
    resetBlockModals,
  };
}

export type BlockUserFlowController = ReturnType<
  typeof useBlockUserFlowController
>;
