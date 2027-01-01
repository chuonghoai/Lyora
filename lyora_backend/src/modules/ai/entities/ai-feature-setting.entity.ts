import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import type { PostModerationFailMode } from '../enums/ai-telemetry.enums';

export const GLOBAL_AI_SETTINGS_SCOPE = 'GLOBAL';

@Entity('ai_feature_settings')
@Index('UQ_ai_feature_settings_scope_active', ['scope'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class AiFeatureSetting extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 32, default: GLOBAL_AI_SETTINGS_SCOPE })
  scope: string;

  @Column({ type: 'boolean', default: true })
  aiChatEnabled: boolean;

  @Column({ type: 'int', default: 14 })
  aiChatHistoryLimit: number;

  @Column({ type: 'int', default: 1536 })
  aiChatMaxOutputTokens: number;

  @Column({ type: 'boolean', default: true })
  postSuggestionEnabled: boolean;

  @Column({ type: 'int', default: 30 })
  postSuggestionDailyQuotaPerUser: number;

  @Column({ type: 'boolean', default: true })
  postModerationEnabled: boolean;

  @Column({ type: 'varchar', length: 16, default: 'FAIL_CLOSED' })
  postModerationFailMode: PostModerationFailMode;

  @Column({ type: 'boolean', default: true })
  postTaggingEnabled: boolean;

  @Column({ type: 'int', default: 20 })
  postTaggingBatchSize: number;

  @Column({ type: 'boolean', default: true })
  feedRankingEnabled: boolean;

  @Column({ type: 'boolean', default: true })
  messageSummaryEnabled: boolean;

  @Column({ type: 'uuid', nullable: true })
  updatedById?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'updatedById' })
  updatedBy?: User | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  updatedNote?: string | null;
}
