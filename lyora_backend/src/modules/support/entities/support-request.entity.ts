import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import {
  SupportRequestCategory,
  SupportRequestStatus,
} from '../enums/support.enums';
import { SupportConversation } from './support-conversation.entity';
import { SupportRequestHistory } from './support-request-history.entity';

@Entity('support_requests')
@Index('IDX_support_requests_client_created', ['clientId', 'createdAt'])
@Index('IDX_support_requests_status_created', ['status', 'createdAt'])
@Index('IDX_support_requests_primary_admin', ['primaryAdminId'])
@Index('IDX_support_requests_conversation', ['conversationId'])
export class SupportRequest extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'client_id' })
  clientId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'client_id' })
  client: User;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  attachments: Array<{
    id: string;
    type: 'IMAGE' | 'VIDEO';
    url: string;
    fileName?: string | null;
    mimeType?: string | null;
    size?: number | null;
  }>;

  @Column({ type: 'varchar', length: 40 })
  category: SupportRequestCategory;

  @Column({
    type: 'varchar',
    length: 20,
    default: SupportRequestStatus.PENDING,
  })
  status: SupportRequestStatus;

  @Column({ type: 'uuid', nullable: true, name: 'primary_admin_id' })
  primaryAdminId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'primary_admin_id' })
  primaryAdmin?: User | null;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'conversation_id',
  })
  conversationId: string | null;

  @ManyToOne(() => SupportConversation, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: SupportConversation | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'accepted_at' })
  acceptedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'resolved_at' })
  resolvedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'closed_at' })
  closedAt: Date | null;

  @OneToMany(() => SupportRequestHistory, (history) => history.request)
  histories: SupportRequestHistory[];
}
