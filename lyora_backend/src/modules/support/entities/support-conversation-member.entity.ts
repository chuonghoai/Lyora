import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { SupportConversationMemberRole } from '../enums/support.enums';
import { SupportConversation } from './support-conversation.entity';

@Entity('support_conversation_members')
@Index('UQ_support_conv_members_conv_user', ['conversationId', 'userId'], {
  unique: true,
})
@Index('IDX_support_conv_members_user_active', ['userId', 'isActive'])
export class SupportConversationMember extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId: string;

  @ManyToOne(
    () => SupportConversation,
    (conversation) => conversation.members,
    {
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'conversation_id' })
  conversation: SupportConversation;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 24, name: 'member_role' })
  memberRole: SupportConversationMemberRole;

  @Column({
    type: 'timestamptz',
    default: () => 'now()',
    name: 'joined_at',
  })
  joinedAt: Date;

  @Column({ type: 'uuid', nullable: true, name: 'added_by' })
  addedBy: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'added_by' })
  addedByUser?: User | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'left_at' })
  leftAt: Date | null;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'timestamptz', nullable: true, name: 'last_read_at' })
  lastReadAt: Date | null;
}
