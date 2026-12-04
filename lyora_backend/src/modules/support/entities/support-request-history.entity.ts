import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { SupportHistoryAction } from '../enums/support.enums';
import { SupportConversation } from './support-conversation.entity';
import { SupportRequest } from './support-request.entity';

@Entity('support_request_histories')
@Index('IDX_support_histories_request', ['requestId', 'createdAt'])
@Index('IDX_support_histories_conv', ['conversationId', 'createdAt'])
export class SupportRequestHistory extends AbstractBaseEntity {
  @Column({ type: 'uuid', nullable: true, name: 'request_id' })
  requestId: string | null;

  @ManyToOne(() => SupportRequest, (request) => request.histories, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'request_id' })
  request?: SupportRequest | null;

  @Column({ type: 'uuid', nullable: true, name: 'conversation_id' })
  conversationId: string | null;

  @ManyToOne(
    () => SupportConversation,
    (conversation) => conversation.histories,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'conversation_id' })
  conversation?: SupportConversation | null;

  @Column({ type: 'uuid', nullable: true, name: 'actor_id' })
  actorId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor?: User | null;

  @Column({ type: 'varchar', length: 40 })
  action: SupportHistoryAction;

  @Column({ type: 'varchar', length: 500 })
  detail: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
