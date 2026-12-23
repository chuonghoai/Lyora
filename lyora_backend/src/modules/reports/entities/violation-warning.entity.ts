import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import {
  ReportAction,
  ReportReason,
  ReportTargetType,
} from '../enums/report.enums';

/**
 * Cảnh cáo vi phạm gửi tới người bị báo cáo sau khi Quản trị viên xử lý vụ việc
 * (cảnh cáo, ẩn bài, gỡ bài hoặc khóa tài khoản). Chỉ chính người đó xem được.
 */
@Entity('violation_warnings')
@Index('IDX_violation_warnings_user_createdAt', ['userId', 'createdAt'])
@Index('IDX_violation_warnings_post', ['postId'])
export class ViolationWarning extends AbstractBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_violation_warnings_userId',
  })
  user: User;

  @Column({ type: 'varchar', length: 16 })
  targetType: ReportTargetType;

  /** Bài viết bị xử lý (null khi cảnh cáo tài khoản). Không gắn khóa ngoại để giữ lịch sử khi bài bị xóa. */
  @Column({ type: 'uuid', nullable: true })
  postId?: string | null;

  /** Trích đoạn bài viết tại thời điểm xử lý (bài có thể đã bị gỡ). */
  @Column({ type: 'text', nullable: true })
  postExcerpt?: string | null;

  @Column({ type: 'varchar', length: 16 })
  action: ReportAction;

  /** Khóa luôn tài khoản khi xử lý bài viết. */
  @Column({ type: 'boolean', default: false })
  accountLocked: boolean;

  @Column({ type: 'varchar', array: true, default: '{}' })
  reasons: ReportReason[];

  @Column({ type: 'text' })
  note: string;

  @Column({ type: 'uuid', nullable: true })
  issuedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt?: Date | null;
}
