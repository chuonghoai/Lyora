import {
  formatLastMessagePreview,
  normalizeSharedPostPath,
  type ChatMessage,
  type MessageAttachment,
} from '@/features/messages';

export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export interface ComposerSendMediaInput {
  id: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'FILE';
}

export type ComposerSendPlanItem =
  | { kind: 'AUDIO'; attachReply: boolean }
  | {
      kind: 'FILES';
      mediaType: 'IMAGE' | 'VIDEO' | 'FILE';
      fileIds: string[];
      attachReply: boolean;
    }
  | { kind: 'POST'; attachReply: boolean }
  | { kind: 'TEXT'; content: string; attachReply: boolean };

/**
 * Tách tin nhắn đính kèm media/bài viết và văn bản thành các tin nhắn độc lập theo thứ tự:
 * Audio -> Ảnh -> Video -> Bài viết -> Văn bản.
 */
export function buildComposerSendPlan(params: {
  trimmedText: string;
  hasAudio: boolean;
  files: readonly ComposerSendMediaInput[];
  hasPost: boolean;
}): ComposerSendPlanItem[] {
  const plan: ComposerSendPlanItem[] = [];
  let replyUsed = false;

  const consumeReply = (): boolean => {
    if (replyUsed) return false;
    replyUsed = true;
    return true;
  };

  if (params.hasAudio) {
    plan.push({ kind: 'AUDIO', attachReply: consumeReply() });
  }

  const imageIds = params.files
    .filter((f) => f.mediaType === 'IMAGE')
    .map((f) => f.id);
  if (imageIds.length > 0) {
    plan.push({
      kind: 'FILES',
      mediaType: 'IMAGE',
      fileIds: imageIds,
      attachReply: consumeReply(),
    });
  }

  const videoIds = params.files
    .filter((f) => f.mediaType === 'VIDEO')
    .map((f) => f.id);
  if (videoIds.length > 0) {
    plan.push({
      kind: 'FILES',
      mediaType: 'VIDEO',
      fileIds: videoIds,
      attachReply: consumeReply(),
    });
  }

  const docIds = params.files
    .filter((f) => f.mediaType === 'FILE')
    .map((f) => f.id);
  if (docIds.length > 0) {
    plan.push({
      kind: 'FILES',
      mediaType: 'FILE',
      fileIds: docIds,
      attachReply: consumeReply(),
    });
  }

  if (params.hasPost) {
    plan.push({ kind: 'POST', attachReply: consumeReply() });
  }

  if (params.trimmedText.length > 0) {
    plan.push({
      kind: 'TEXT',
      content: params.trimmedText,
      attachReply: consumeReply(),
    });
  }

  return plan;
}

/**
 * Nhóm tin nhắn theo cụm thời gian cách nhau >= 2 giờ.
 * Chỉ tin nhắn mới nhất (cuối cùng) trong mỗi cụm mới hiển thị nhãn giờ HH:mm.
 */
export function computeMessageClusterTimestampSet(
  messages: readonly (Pick<ChatMessage, 'id' | 'createdAt'> & {
    type?: ChatMessage['type'];
  })[],
  gapMs = TWO_HOURS_MS,
): Set<string> {
  const visibleIds = new Set<string>();
  const regularMessages = messages.filter((m) => m.type !== 'SYSTEM');
  if (regularMessages.length === 0) return visibleIds;

  for (let i = 0; i < regularMessages.length; i += 1) {
    const current = regularMessages[i];
    const next = regularMessages[i + 1];
    if (!next) {
      visibleIds.add(current.id);
      continue;
    }

    const currentMs = new Date(current.createdAt).getTime();
    const nextMs = new Date(next.createdAt).getTime();
    if (!Number.isFinite(currentMs) || !Number.isFinite(nextMs)) {
      visibleIds.add(current.id);
      continue;
    }

    if (nextMs - currentMs >= gapMs) {
      visibleIds.add(current.id);
    }
  }

  return visibleIds;
}

export function buildMessageReplyPreviewText(message: ChatMessage): string {
  return formatLastMessagePreview(message);
}

export function getCopyableMessageText(message: ChatMessage): string {
  if (message.type === 'SYSTEM' || message.isRecalled) return '';
  const text = message.content?.trim() ?? '';
  if (message.type === 'POST') {
    const postPath = message.sharedPostId
      ? normalizeSharedPostPath(message.sharedPostId)
      : message.sharedPostUrl?.trim() ?? '';
    if (text && postPath) return `${text}\n${postPath}`;
    return postPath || text;
  }
  return text;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback sang textarea phía dưới nếu clipboard API bị chặn
    }
  }
  if (typeof document === 'undefined' || !document.body) return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  try {
    textarea.select();
    return Boolean(document.execCommand('copy'));
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function resolveDownloadExtension(attachment: MessageAttachment): string {
  const fromName = attachment.fileName?.split('.').pop()?.trim().toLowerCase();
  if (fromName && fromName.length <= 8 && /^[a-z0-9]+$/.test(fromName)) {
    return fromName;
  }
  const mime = (attachment.mimeType ?? '').toLowerCase();
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('wordprocessingml')) return 'docx';
  if (mime.includes('msword')) return 'doc';
  if (mime.includes('spreadsheetml')) return 'xlsx';
  if (mime.includes('ms-excel')) return 'xls';
  if (mime.includes('presentationml')) return 'pptx';
  if (mime.includes('ms-powerpoint')) return 'ppt';
  if (mime.includes('text/plain')) return 'txt';
  if (mime.includes('zip')) return 'zip';
  if (attachment.type === 'IMAGE') return 'jpg';
  if (attachment.type === 'VIDEO') return 'mp4';
  if (attachment.type === 'FILE') return 'bin';
  return 'webm';
}

export function formatChatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function downloadChatAttachment(
  attachment: MessageAttachment,
): Promise<void> {
  if (!attachment.url) return;
  const ext = resolveDownloadExtension(attachment);
  const safeType = (attachment.type ?? 'file').toLowerCase();
  const safeId = (attachment.id ?? String(Date.now())).slice(0, 8);
  const fileName =
    attachment.fileName?.trim() ||
    `lyora-${safeType}-${safeId}.${ext}`;

  try {
    const response = await fetch(attachment.url);
    if (!response.ok) {
      throw new Error('Download failed');
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    const link = document.createElement('a');
    link.href = attachment.url;
    link.download = fileName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
