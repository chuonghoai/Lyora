import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Post } from '../../posts/entities/post.entity';
import { SupportConversation } from '../../support/entities/support-conversation.entity';
import { User } from '../../users/entities/user.entity';
import { MessageConversationScope, MessageType } from '../enums/message.enums';
import { MessageAttachment } from '../interfaces/message.interface';

@Entity('messages')
export class Message extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 16, name: 'conversation_scope' })
  conversationScope: MessageConversationScope;

  @Column({ type: 'uuid', nullable: true, name: 'social_conversation_id' })
  socialConversationId: string | null;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'social_conversation_id' })
  socialConversation?: Conversation | null;

  @Column({ type: 'uuid', nullable: true, name: 'support_conversation_id' })
  supportConversationId: string | null;

  @ManyToOne(() => SupportConversation, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'support_conversation_id' })
  supportConversation?: SupportConversation | null;

  @Column({ type: 'uuid', name: 'sender_id' })
  senderId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender?: User;

  @Column({ type: 'varchar', length: 16 })
  type: MessageType;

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

  @ManyToOne(() => Message, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reply_to_message_id' })
  replyToMessage?: Message | null;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'client_message_id',
  })
  clientMessageId: string | null;

  @Column({ type: 'boolean', default: false, name: 'is_recalled' })
  isRecalled: boolean;

  @Column({ type: 'timestamptz', nullable: true, name: 'recalled_at' })
  recalledAt: Date | null;
}
