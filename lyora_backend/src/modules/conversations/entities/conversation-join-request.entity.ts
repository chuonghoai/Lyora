import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { Conversation } from './conversation.entity';

export type ConversationJoinRequestStatus =
  | 'PENDING_APPROVAL'
  | 'PENDING_USER_CONSENT'
  | 'APPROVED'
  | 'REJECTED'
  | 'DECLINED_BY_USER';

@Entity('conversation_join_requests')
@Index('IDX_conv_join_req_conv_status', ['conversationId', 'status'])
@Index('IDX_conv_join_req_target_status', ['targetUserId', 'status'])
export class ConversationJoinRequest extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @Column({ type: 'uuid', name: 'target_user_id' })
  targetUserId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_user_id' })
  targetUser?: User;

  @Column({ type: 'uuid', nullable: true, name: 'invited_by_id' })
  invitedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy?: User | null;

  @Column({
    type: 'varchar',
    length: 24,
    default: 'PENDING_APPROVAL',
  })
  status: ConversationJoinRequestStatus;

  @Column({
    type: 'jsonb',
    default: () => `'[]'`,
    name: 'blocked_conflict_user_ids',
  })
  blockedConflictUserIds: string[];

  @Column({ type: 'uuid', nullable: true, name: 'reviewed_by_id' })
  reviewedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy?: User | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'reviewed_at' })
  reviewedAt: Date | null;
}
