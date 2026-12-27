export type LyoraGuideAudience = 'COMMON' | 'CLIENT' | 'ADMIN';

export type LyoraGuideCategory =
  | 'AUTH'
  | 'FEED_POST'
  | 'HASHTAG_MENTION'
  | 'MEDIA_VIDEO'
  | 'SEARCH'
  | 'FRIENDS'
  | 'GROUPS'
  | 'MESSAGES'
  | 'PROFILE'
  | 'SECURITY_PRIVACY'
  | 'REPORTS_WARNINGS'
  | 'SUPPORT'
  | 'APPEAL_MODERATION'
  | 'ADMIN_DASHBOARD'
  | 'ADMIN_USERS'
  | 'ADMIN_POSTS'
  | 'ADMIN_GROUPS'
  | 'ADMIN_REPORTS'
  | 'ADMIN_SUPPORT'
  | 'ADMIN_MESSAGES'
  | 'ADMIN_SETTINGS'
  | 'POLICY'
  | 'UNSUPPORTED';

export interface LyoraGuideEntry {
  id: string;
  audience: LyoraGuideAudience;
  category: LyoraGuideCategory;
  title: string;
  routePath?: string;
  uiEntryPoint: string;
  prerequisites?: string[];
  steps: string[];
  exactUiLabels: string[];
  limitations?: string[];
  keywords: string[];
  relatedGuideIds?: string[];
  sourceFiles: string[];
  lastVerifiedAt: string;
}

export interface RetrievedKnowledgeBundle {
  guides: LyoraGuideEntry[];
  topScore: number;
}
