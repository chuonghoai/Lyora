import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { GroupMemberRole, GroupMemberStatus } from '../enums/group.enums';
import type { GroupJoinAnswer } from '../interfaces/group-data.interface';
import { Group } from './group.entity';

@Entity('group_members')
@Index(['groupId', 'status', 'createdAt'])
@Index(['userId', 'status'])
export class GroupMember extends AbstractBaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  groupId: string;

  @ManyToOne(() => Group, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'groupId' })
  group?: Group;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({
    type: 'enum',
    enum: GroupMemberRole,
    default: GroupMemberRole.MEMBER,
  })
  role: GroupMemberRole;

  @Column({
    type: 'enum',
    enum: GroupMemberStatus,
    default: GroupMemberStatus.APPROVED,
  })
  status: GroupMemberStatus;

  @Column({ type: 'jsonb', nullable: true })
  joinAnswers?: GroupJoinAnswer[] | null;

  @Column({ type: 'uuid', nullable: true })
  invitedById?: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  joinedAt?: Date | null;
}
