export const conversationKeys = {
  all: ['conversations'] as const,
  lists: () => [...conversationKeys.all, 'list'] as const,
  list: (params?: unknown) => [...conversationKeys.lists(), params] as const,
  details: () => [...conversationKeys.all, 'detail'] as const,
  detail: (id: string) => [...conversationKeys.details(), id] as const,
  membersPrefix: (id: string) =>
    [...conversationKeys.all, 'members', id] as const,
  members: (id: string, search = '') =>
    [...conversationKeys.all, 'members', id, search.trim()] as const,
  bans: (id: string) => [...conversationKeys.all, 'bans', id] as const,
  joinRequests: (id: string) =>
    [...conversationKeys.all, 'join-requests', id] as const,
  pendingBlockedInvitations: () =>
    [...conversationKeys.all, 'pending-blocked-invitations'] as const,
  friends: () => ['friends'] as const,
};
