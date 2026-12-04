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
  SupportConversationStatus,
  SupportConversationType,
  SupportRelatedEntityType,
} from '../enums/support.enums';
import { SupportConversationMember } from './support-conversation-member.entity';
import { SupportRequestHistory } from './support-request-history.entity';

@Entity('support_conversations')
@Index(
  'UQ_support_conversations_related_entity',
  ['relatedEntityType', 'relatedEntityId'],
  {
    unique: true,
    where:
      '"related_entity_type" = \'POST_APPEAL\' AND "related_entity_id" IS NOT NULL AND "deletedAt" IS NULL',
  },
)
@Index('UQ_support_conversations_admin_direct_pair', ['directPairKey'], {
  unique: true,
  where: '"type" = \'ADMIN_DIRECT\' AND "deletedAt" IS NULL',
})
@Index(
  'UQ_support_conversations_support_client_admin',
  ['clientId', 'primaryAdminId'],
  {
    unique: true,
    where:
      '"type" = \'SUPPORT\' AND "client_id" IS NOT NULL AND "primary_admin_id" IS NOT NULL AND "deletedAt" IS NULL',
  },
)
@Index('IDX_support_conversations_type_status', ['type', 'status', 'updatedAt'])
@Index('IDX_support_conversations_client', ['clientId'], {
  where: '"client_id" IS NOT NULL',
})
export class SupportConversation extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 24 })
  type: SupportConversationType;

  @Column({ type: 'varchar', length: 200 })
  subject: string;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'avatar_url' })
  avatarUrl: string | null;

  @Column({
    type: 'varchar',
    length: 16,
    default: SupportConversationStatus.ACTIVE,
  })
  status: SupportConversationStatus;

  @Column({ type: 'uuid', nullable: true, name: 'client_id' })
  clientId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'client_id' })
  client?: User | null;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: true,
    name: 'related_entity_type',
  })
  relatedEntityType: SupportRelatedEntityType | null;

  @Column({ type: 'uuid', nullable: true, name: 'related_entity_id' })
  relatedEntityId: string | null;

  @Column({
    type: 'varchar',
    length: 80,
    nullable: true,
    name: 'direct_pair_key',
  })
  directPairKey: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'created_by' })
  createdBy: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator?: User | null;

  @Column({ type: 'uuid', nullable: true, name: 'primary_admin_id' })
  primaryAdminId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'primary_admin_id' })
  primaryAdmin?: User | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'closed_at' })
  closedAt: Date | null;

  @OneToMany(() => SupportConversationMember, (member) => member.conversation)
  members: SupportConversationMember[];

  @OneToMany(() => SupportRequestHistory, (history) => history.conversation)
  histories: SupportRequestHistory[];
}
