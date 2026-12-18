import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import {
  ReportAction,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../enums/report.enums';

/**
 * Một lượt báo cáo vi phạm của người dùng.
 * - targetType = POST: targetId là id bài viết, targetOwnerId là tác giả bài.
 * - targetType = USER: targetId và targetOwnerId đều là id tài khoản bị báo cáo.
 */
@Entity('reports')
@Index('IDX_reports_target', ['targetType', 'targetId', 'status'])
@Index('IDX_reports_status_createdAt', ['status', 'createdAt'])
@Index(
  'UQ_reports_pending_reporter_target',
  ['reporterId', 'targetType', 'targetId'],
  { unique: true, where: `"status" = 'PENDING' AND "deletedAt" IS NULL` },
)
export class Report extends AbstractBaseEntity {
  @Index('IDX_reports_reporterId')
  @Column({ type: 'uuid' })
  reporterId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'reporterId',
    foreignKeyConstraintName: 'FK_reports_reporterId',
  })
  reporter: User;

  @Column({ type: 'varchar', length: 16 })
  targetType: ReportTargetType;

  @Column({ type: 'uuid' })
  targetId: string;

  @Index('IDX_reports_targetOwnerId')
  @Column({ type: 'uuid' })
  targetOwnerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'targetOwnerId',
    foreignKeyConstraintName: 'FK_reports_targetOwnerId',
  })
  targetOwner: User;

  @Column({ type: 'varchar', length: 40 })
  reason: ReportReason;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 16, default: ReportStatus.PENDING })
  status: ReportStatus;

  @Column({ type: 'varchar', length: 16, nullable: true })
  action?: ReportAction | null;

  /** Báo cáo bài viết: admin khóa luôn tài khoản tác giả khi xử lý. */
  @Column({ type: 'boolean', default: false })
  ownerLocked: boolean;

  @Column({ type: 'text', nullable: true })
  resolutionNote?: string | null;

  @Column({ type: 'uuid', nullable: true })
  resolvedById?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'resolvedById',
    foreignKeyConstraintName: 'FK_reports_resolvedById',
  })
  resolvedBy?: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt?: Date | null;
}
