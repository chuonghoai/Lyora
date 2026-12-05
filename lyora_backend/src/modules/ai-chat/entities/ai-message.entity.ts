import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import type { MessageAttachment } from '../../messages/interfaces/message.interface';
import { Post } from '../../posts/entities/post.entity';
import {
  AiMessageSenderRole,
  AiMessageStatus,
  AiMessageType,
} from '../enums/ai-chat.enums';
import { AiConversation } from './ai-conversation.entity';

@Entity('ai_messages')
export class AiMessage extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'ai_conversation_id' })
  aiConversationId: string;

  @ManyToOne(() => AiConversation, (conv) => conv.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ai_conversation_id' })
  conversation?: AiConversation;

  @Column({ type: 'varchar', length: 16, name: 'sender_role' })
  senderRole: AiMessageSenderRole;

  @Column({ type: 'varchar', length: 16 })
  type: AiMessageType;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  attachments: MessageAttachment[];

  @Column({ type: 'uuid', nullable: true, name: 'shared_post_id' })
  sharedPostId: string | null;

  @ManyToOne(() => Post, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'shared_post_id' })
  sharedPost?: Post | null;

  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
    name: 'shared_post_url',
  })
  sharedPostUrl: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'reply_to_message_id' })
  replyToMessageId: string | null;

  @ManyToOne(() => AiMessage, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reply_to_message_id' })
  replyToMessage?: AiMessage | null;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'client_message_id',
  })
  clientMessageId: string | null;

  @Column({
    type: 'varchar',
    length: 16,
    default: AiMessageStatus.COMPLETED,
  })
  status: AiMessageStatus;

  @Column({ type: 'varchar', length: 80, nullable: true, name: 'model_name' })
  modelName: string | null;

  @Column({ type: 'integer', nullable: true, name: 'latency_ms' })
  latencyMs: number | null;
}
