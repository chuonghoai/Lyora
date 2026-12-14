import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import {
  AiActorRole,
  AiFeatureType,
  AiUsageStatus,
} from '../enums/ai-telemetry.enums';

@Entity('ai_usage_logs')
@Index('IDX_ai_usage_logs_created_at', ['createdAt'])
@Index('IDX_ai_usage_logs_feature_created', ['feature', 'createdAt'])
@Index('IDX_ai_usage_logs_status_created', ['status', 'createdAt'])
@Index('IDX_ai_usage_logs_user_created', ['userId', 'createdAt'])
export class AiUsageLog extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 32 })
  feature: AiFeatureType;

  @Column({ type: 'varchar', length: 24 })
  status: AiUsageStatus;

  @Column({ type: 'varchar', length: 48, nullable: true })
  errorCode?: string | null;

  @Column({ type: 'varchar', length: 32, default: 'gemini' })
  provider: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  modelName?: string | null;

  @Column({ type: 'boolean', default: false })
  isFallback: boolean;

  @Column({ type: 'int', nullable: true })
  latencyMs?: number | null;

  @Column({ type: 'int', nullable: true })
  promptTokens?: number | null;

  @Column({ type: 'int', nullable: true })
  outputTokens?: number | null;

  @Column({ type: 'int', nullable: true })
  totalTokens?: number | null;

  @Column({ type: 'uuid', nullable: true })
  userId?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'userId' })
  user?: User | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  actorRole?: AiActorRole | null;

  /** Chỉ lưu metadata kỹ thuật (tone, categories, batchSize...), tuyệt đối không lưu nội dung prompt/phản hồi người dùng. */
  @Column({ type: 'jsonb', default: () => `'{}'` })
  metadata: Record<string, unknown>;
}
