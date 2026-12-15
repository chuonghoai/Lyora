import { Column, Entity, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { HashtagStatus } from '../enums/hashtag-status.enum';

@Entity('hashtags')
export class Hashtag extends AbstractBaseEntity {
  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 60, name: 'normalized_name' })
  normalizedName: string;

  @Index()
  @Column({ type: 'varchar', length: 60 })
  slug: string;

  @Index()
  @Column({
    type: 'varchar',
    length: 16,
    default: HashtagStatus.ACTIVE,
  })
  status: HashtagStatus;

  @Index()
  @Column({ type: 'boolean', default: false, name: 'is_featured' })
  isFeatured: boolean;

  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
    name: 'moderation_reason',
  })
  moderationReason?: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'moderated_by_id' })
  moderatedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'moderated_at' })
  moderatedAt?: Date | null;
}
