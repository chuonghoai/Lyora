import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { AccountAppealStatus } from '../enums/report.enums';

/** Khiếu nại của người dùng khi tài khoản bị khóa (gửi từ màn hình đăng nhập). */
@Entity('account_appeals')
@Index('IDX_account_appeals_status_createdAt', ['status', 'createdAt'])
@Index('UQ_account_appeals_pending_user', ['userId'], {
  unique: true,
  where: `"status" = 'PENDING' AND "deletedAt" IS NULL`,
})
export class AccountAppeal extends AbstractBaseEntity {
  @Index('IDX_account_appeals_userId')
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_account_appeals_userId',
  })
  user: User;

  /** Lý do khóa tại thời điểm gửi khiếu nại (giữ lại để đối chiếu). */
  @Column({ type: 'varchar', length: 500, nullable: true })
  lockReasonSnapshot?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lockedAtSnapshot?: Date | null;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar', length: 16, default: AccountAppealStatus.PENDING })
  status: AccountAppealStatus;

  @Column({ type: 'text', nullable: true })
  adminNote?: string | null;

  @Column({ type: 'uuid', nullable: true })
  resolvedById?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'resolvedById',
    foreignKeyConstraintName: 'FK_account_appeals_resolvedById',
  })
  resolvedBy?: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt?: Date | null;
}
