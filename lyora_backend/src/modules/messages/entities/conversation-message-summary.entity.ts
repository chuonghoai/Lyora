import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { User } from '../../users/entities/user.entity';
import type {
  ConversationMessageSummaryParticipantItem,
  ConversationMessageSummaryScope,
} from '../interfaces/message-summary.interface';
import { Message } from './message.entity';

@Entity('conversation_message_summaries')
@Index('IDX_conv_msg_summaries_conv_owner_anchor', [
  'conversationId',
  'ownerId',
  'anchorMessageCreatedAt',
])
export class ConversationMessageSummary extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @Column({ type: 'uuid', name: 'owner_id' })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User;

  @Column({ type: 'uuid', nullable: true, name: 'anchor_message_id' })
  anchorMessageId: string | null;

  @ManyToOne(() => Message, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'anchor_message_id' })
  anchorMessage?: Message | null;

  @Column({ type: 'timestamptz', name: 'anchor_message_created_at' })
  anchorMessageCreatedAt: Date;

  @Column({ type: 'uuid', nullable: true, name: 'from_message_id' })
  fromMessageId: string | null;

  @ManyToOne(() => Message, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'from_message_id' })
  fromMessage?: Message | null;

  @Column({ type: 'timestamptz', name: 'from_message_created_at' })
  fromMessageCreatedAt: Date;

  @Column({ type: 'integer', name: 'message_count' })
  messageCount: number;

  @Column({ type: 'varchar', length: 16, name: 'summary_scope' })
  summaryScope: ConversationMessageSummaryScope;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'text' })
  overview: string;

  @Column({ type: 'jsonb', name: 'key_points', default: () => `'[]'` })
  keyPoints: string[];

  @Column({ type: 'jsonb', name: 'action_items', default: () => `'[]'` })
  actionItems: string[];

  @Column({
    type: 'jsonb',
    name: 'participants_summary',
    default: () => `'[]'`,
  })
  participantsSummary: ConversationMessageSummaryParticipantItem[];

  @Column({ type: 'varchar', length: 80, nullable: true, name: 'model_name' })
  modelName: string | null;
}
