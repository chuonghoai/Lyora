import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

export const GLOBAL_CONTENT_LIMIT_SCOPE = 'GLOBAL';

@Entity('content_limit_settings')
@Index('UQ_content_limit_settings_scope_active', ['scope'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class ContentLimitSetting extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 32, default: GLOBAL_CONTENT_LIMIT_SCOPE })
  scope: string;

  @Column({ type: 'boolean', default: false })
  isUnlimited: boolean;

  @Column({ type: 'int', default: 8 })
  postMaxFiles: number;

  @Column({ type: 'int', default: 25 })
  postMaxFileSizeMb: number;

  @Column({ type: 'int', default: 8 })
  messageMaxFiles: number;

  @Column({ type: 'int', default: 25 })
  messageMaxFileSizeMb: number;

  @Column({ type: 'int', default: 5 })
  profileImageMaxSizeMb: number;

  @Column({ type: 'int', default: 10 })
  groupImageMaxSizeMb: number;

  @Column({ type: 'int', default: 5000 })
  postMaxCharacters: number;

  @Column({ type: 'int', default: 1000 })
  commentMaxCharacters: number;

  @Column({ type: 'int', default: 5000 })
  messageMaxCharacters: number;

  @Column({ type: 'uuid', nullable: true })
  updatedById?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'updatedById' })
  updatedBy?: User | null;
}
