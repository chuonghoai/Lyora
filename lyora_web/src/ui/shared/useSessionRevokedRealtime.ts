import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast, webSocketService } from '@/core';
import { authKeys, authService } from '@/features/auth';
import { ROUTES } from '@/routes/paths';

/**
 * Tự động đăng xuất ngay khi phiên của thiết bị này bị thu hồi từ nơi khác,
 * và làm mới danh sách phiên khi tài khoản có phiên mới/kết thúc.
 * Dùng chung cho layout Client và Admin.
 */
export function useSessionRevokedRealtime(): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribeRevoked = webSocketService.subscribe<{
      payload?: { sessionId?: string };
    }>('session.revoked', (event) => {
      const sessionId = event?.payload?.sessionId;
      if (!sessionId || !authService.endRevokedSession(sessionId, { queryClient })) {
        return;
      }
      toast.clear();
      toast.info('Phiên đăng nhập trên thiết bị này đã bị đăng xuất. Vui lòng đăng nhập lại.');
      navigate(ROUTES.AUTH.LOGIN, { replace: true, state: null });
    });
    const unsubscribeUpdated = webSocketService.subscribe('session.updated', () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
    });

    return () => {
      unsubscribeRevoked();
      unsubscribeUpdated();
    };
  }, [navigate, queryClient]);
}
