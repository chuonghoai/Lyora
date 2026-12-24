import { useMutation } from '@tanstack/react-query';
import { conversationService } from '../services/conversation.service';

export function useUploadGroupAvatarMutation() {
  return useMutation({
    mutationFn: (file: File) => conversationService.uploadGroupAvatar(file),
  });
}
