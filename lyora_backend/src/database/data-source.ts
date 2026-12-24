import * as dotenv from 'dotenv';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { parsePostgresConnectionConfig } from './postgres-connection.util';
import { AiFeatureSetting } from '../modules/ai/entities/ai-feature-setting.entity';
import { AiUsageLog } from '../modules/ai/entities/ai-usage-log.entity';
import { AiConversation } from '../modules/ai-chat/entities/ai-conversation.entity';
import { AiMessage } from '../modules/ai-chat/entities/ai-message.entity';
import { UserBlock } from '../modules/blocks/entities/user-block.entity';
import { ConversationMember } from '../modules/conversations/entities/conversation-member.entity';
import { Conversation } from '../modules/conversations/entities/conversation.entity';
import { IdempotencyRecord } from '../modules/conversations/entities/idempotency-record.entity';
import { Friendship } from '../modules/friends/entities/friendship.entity';
import { GroupMember } from '../modules/groups/entities/group-member.entity';
import { Group } from '../modules/groups/entities/group.entity';
import { CommentMention } from '../modules/hashtags/entities/comment-mention.entity';
import { Hashtag } from '../modules/hashtags/entities/hashtag.entity';
import { PostHashtag } from '../modules/hashtags/entities/post-hashtag.entity';
import { PostMention } from '../modules/hashtags/entities/post-mention.entity';
import { MessageReaction } from '../modules/messages/entities/message-reaction.entity';
import { ConversationMessageSummary } from '../modules/messages/entities/conversation-message-summary.entity';
import { Message } from '../modules/messages/entities/message.entity';
import { Notification } from '../modules/notifications/entities/notification.entity';
import { PlatformActivityHourly } from '../modules/platform-activity/entities/platform-activity-hourly.entity';
import { PostAppeal } from '../modules/posts/entities/post-appeal.entity';
import { PostBookmark } from '../modules/posts/entities/post-bookmark.entity';
import { PostCommentReaction } from '../modules/posts/entities/post-comment-reaction.entity';
import { PostComment } from '../modules/posts/entities/post-comment.entity';
import { PostFeedback } from '../modules/posts/entities/post-feedback.entity';
import { PostModerationReview } from '../modules/posts/entities/post-moderation-review.entity';
import { PostReaction } from '../modules/posts/entities/post-reaction.entity';
import { PostShare } from '../modules/posts/entities/post-share.entity';
import { Post } from '../modules/posts/entities/post.entity';
import { SupportConversationMember } from '../modules/support/entities/support-conversation-member.entity';
import { SupportConversation } from '../modules/support/entities/support-conversation.entity';
import { SupportRequestHistory } from '../modules/support/entities/support-request-history.entity';
import { SupportRequest } from '../modules/support/entities/support-request.entity';
import { ContentLimitSetting } from '../modules/system-settings/entities/content-limit-setting.entity';
import { AccountAppeal } from '../modules/reports/entities/account-appeal.entity';
import { ViolationWarning } from '../modules/reports/entities/violation-warning.entity';
import { Report } from '../modules/reports/entities/report.entity';
import { User } from '../modules/users/entities/user.entity';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawUrl =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/lyora_db';
const { url, ssl } = parsePostgresConnectionConfig(rawUrl);

export const AppDataSource = new DataSource({
  type: 'postgres',
  url,
  ssl,
  entities: [
    User,
    UserBlock,
    Friendship,
    Group,
    GroupMember,
    Notification,
    PlatformActivityHourly,
    Conversation,
    ConversationMember,
    IdempotencyRecord,
    Message,
    MessageReaction,
    ConversationMessageSummary,
    Post,
    PostReaction,
    PostComment,
    PostCommentReaction,
    PostShare,
    PostAppeal,
    PostBookmark,
    PostFeedback,
    PostModerationReview,
    Hashtag,
    PostHashtag,
    PostMention,
    CommentMention,
    AiFeatureSetting,
    ContentLimitSetting,
    AiUsageLog,
    AiConversation,
    AiMessage,
    SupportConversation,
    SupportConversationMember,
    SupportRequest,
    SupportRequestHistory,
    Report,
    AccountAppeal,
    ViolationWarning,
  ],
  migrations: [path.join(__dirname, 'migrations/*{.ts,.js}')],
  synchronize: false,
  logging: false,
});
