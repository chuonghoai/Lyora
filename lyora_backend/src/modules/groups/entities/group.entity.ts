import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { GroupJoinPolicy, GroupPrivacy } from '../enums/group.enums';
import type {
  GroupJoinQuestion,
  GroupRule,
} from '../interfaces/group-data.interface';

@Entity('groups')
@Index(['createdAt'])
export class Group extends AbstractBaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverUrl?: string | null;

  @Index()
  @Column({
    type: 'enum',
    enum: GroupPrivacy,
    default: GroupPrivacy.PUBLIC,
  })
  privacy: GroupPrivacy;

  @Column({
    type: 'enum',
    enum: GroupJoinPolicy,
    default: GroupJoinPolicy.OPEN,
  })
  joinPolicy: GroupJoinPolicy;

  @Column({ type: 'boolean', default: false })
  requirePostApproval: boolean;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  joinQuestions: GroupJoinQuestion[];

  @Column({ type: 'jsonb', default: () => `'[]'` })
  rules: GroupRule[];

  @Index()
  @Column({ type: 'uuid' })
  creatorId: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'creatorId' })
  creator: User;

  @Column({ type: 'int', default: 1 })
  membersCount: number;

  @Column({ type: 'int', default: 0 })
  postsCount: number;

  @Index()
  @Column({ type: 'boolean', default: false })
  isLocked: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lockedReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lockedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  lockedById?: string | null;

  @Index()
  @Column({ type: 'boolean', default: false })
  isViolationFlagged: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  violationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  violationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  violationFlaggedById?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarViolationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  avatarViolationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  avatarViolationFlaggedById?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarViolationEvidenceUrl?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverViolationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  coverViolationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  coverViolationFlaggedById?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverViolationEvidenceUrl?: string | null;
}
