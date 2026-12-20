import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { GroupPostApprovalStatus } from '../../groups/enums/group.enums';
import { User } from '../../users/entities/user.entity';
import {
  PostModerationStatus,
  PostTopicsStatus,
  PostVisibility,
} from '../enums/post.enums';
import { PostMediaItem } from '../interfaces/post-media.interface';

@Entity('posts')
@Index(['createdAt'])
@Index('IDX_posts_feed_candidates', [
  'moderationStatus',
  'visibility',
  'createdAt',
])
@Index('IDX_posts_group_feed', [
  'groupId',
  'groupApprovalStatus',
  'groupPinnedAt',
  'createdAt',
])
export class Post extends AbstractBaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  authorId: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @Column({ type: 'text', default: '' })
  content: string;

  @Index()
  @Column({
    type: 'enum',
    enum: PostVisibility,
    default: PostVisibility.PUBLIC,
  })
  visibility: PostVisibility;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  media: PostMediaItem[];

  @Column({ type: 'jsonb', nullable: true })
  taggedUserIds?: string[] | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  sharedPostId?: string | null;

  @Column({ type: 'int', default: 0 })
  reactionsCount: number;

  @Column({ type: 'int', default: 0 })
  commentsCount: number;

  @Column({ type: 'int', default: 0 })
  sharesCount: number;

  @Index()
  @Column({
    type: 'enum',
    enum: PostModerationStatus,
    default: PostModerationStatus.ACTIVE,
  })
  moderationStatus: PostModerationStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  moderationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  moderatedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  moderatedById?: string | null;

  @Index()
  @Column({ type: 'boolean', default: false })
  isViolationFlagged: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  violationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  violationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  violationFlaggedById?: string | null;

  /** Chủ đề do AI gắn (khóa trong POST_TOPICS), tối đa 3. */
  @Column({ type: 'text', array: true, default: () => `'{}'` })
  topics: string[];

  @Index('IDX_posts_topicsStatus')
  @Column({
    type: 'enum',
    enum: PostTopicsStatus,
    default: PostTopicsStatus.PENDING,
  })
  topicsStatus: PostTopicsStatus;

  @Column({ type: 'int', default: 0 })
  topicsAttempts: number;

  /** sha256 nội dung lúc gắn chủ đề, để bài sửa mà nội dung không đổi thì không gọi AI lại. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  contentHash?: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  groupId?: string | null;

  @Column({
    type: 'enum',
    enum: GroupPostApprovalStatus,
    nullable: true,
  })
  groupApprovalStatus?: GroupPostApprovalStatus | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  groupRejectionReason?: string | null;

  @Column({ type: 'uuid', nullable: true })
  groupReviewedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  groupReviewedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  groupPinnedAt?: Date | null;
}
