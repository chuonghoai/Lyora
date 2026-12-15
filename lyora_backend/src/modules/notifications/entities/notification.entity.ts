import { Column, Entity, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';

export enum NotificationType {
  FRIEND_REQUEST = 'FRIEND_REQUEST',
  FRIEND_REQUEST_ACCEPTED = 'FRIEND_REQUEST_ACCEPTED',
  POST_HIDDEN = 'POST_HIDDEN',
  POST_RESTORED = 'POST_RESTORED',
  POST_REMOVED = 'POST_REMOVED',
  COMMENT_REMOVED = 'COMMENT_REMOVED',
  POST_APPEAL_SUBMITTED = 'POST_APPEAL_SUBMITTED',
  POST_APPEAL_REJECTED = 'POST_APPEAL_REJECTED',
  POST_AI_REVIEW_SUBMITTED = 'POST_AI_REVIEW_SUBMITTED',
  POST_AI_REVIEW_APPROVED = 'POST_AI_REVIEW_APPROVED',
  POST_AI_REVIEW_REJECTED = 'POST_AI_REVIEW_REJECTED',
  POST_VIOLATION_FLAGGED = 'POST_VIOLATION_FLAGGED',
  AVATAR_VIOLATION_FLAGGED = 'AVATAR_VIOLATION_FLAGGED',
  COVER_VIOLATION_FLAGGED = 'COVER_VIOLATION_FLAGGED',
  POST_REACTED = 'POST_REACTED',
  POST_COMMENTED = 'POST_COMMENTED',
  COMMENT_REPLIED = 'COMMENT_REPLIED',
  COMMENT_REACTED = 'COMMENT_REACTED',
  POST_SHARED = 'POST_SHARED',
  POST_MENTIONED = 'POST_MENTIONED',
  COMMENT_MENTIONED = 'COMMENT_MENTIONED',
  SYSTEM_ANNOUNCEMENT = 'SYSTEM_ANNOUNCEMENT',
  SUPPORT_REQUEST_CREATED = 'SUPPORT_REQUEST_CREATED',
  SUPPORT_REQUEST_ACCEPTED = 'SUPPORT_REQUEST_ACCEPTED',
  SUPPORT_ADMIN_ADDED = 'SUPPORT_ADMIN_ADDED',
  SUPPORT_ADMIN_REMOVED = 'SUPPORT_ADMIN_REMOVED',
  SUPPORT_ADMIN_ASSIGNED = 'SUPPORT_ADMIN_ASSIGNED',
  SUPPORT_OUTREACH_INITIATED = 'SUPPORT_OUTREACH_INITIATED',
}

@Entity('notifications')
@Index(['recipientId', 'isRead', 'createdAt'])
export class Notification extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'recipient_id' })
  recipientId: string;

  @Column({ type: 'uuid', name: 'actor_id' })
  actorId: string;

  @Column({ type: 'varchar', length: 40 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ type: 'varchar', length: 120, nullable: true, name: 'target_path' })
  targetPath: string | null;

  @Column({ type: 'boolean', default: false, name: 'is_read' })
  isRead: boolean;
}
