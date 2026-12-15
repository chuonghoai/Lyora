import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import {
  PostAiModerationSeverity,
  PostModerationReviewActionType,
  PostModerationReviewStatus,
  PostVisibility,
} from '../enums/post.enums';
import type { MentionInputItem } from '../../hashtags/interfaces/hashtag.interface';
import type { PostMediaItem } from '../interfaces/post-media.interface';
import { Post } from './post.entity';

@Entity('post_moderation_reviews')
@Index('IDX_post_moderation_reviews_status_created', ['status', 'createdAt'])
@Index('IDX_post_moderation_reviews_author_created', ['authorId', 'createdAt'])
export class PostModerationReview extends AbstractBaseEntity {
  @Column({
    type: 'varchar',
    length: 16,
    default: PostModerationReviewActionType.CREATE,
  })
  actionType: PostModerationReviewActionType;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  targetPostId?: string | null;

  @ManyToOne(() => Post, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'targetPostId' })
  targetPost?: Post | null;

  @Column({ type: 'uuid', nullable: true })
  publishedPostId?: string | null;

  @ManyToOne(() => Post, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'publishedPostId' })
  publishedPost?: Post | null;

  @Index()
  @Column({ type: 'uuid' })
  authorId: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({
    type: 'varchar',
    length: 16,
    default: PostVisibility.PUBLIC,
  })
  visibility: PostVisibility;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  media: PostMediaItem[];

  @Column({ type: 'jsonb', nullable: true })
  taggedUserIds?: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  mentions?: MentionInputItem[] | null;

  @Column({ type: 'text', nullable: true })
  authorNote?: string | null;

  @Column({
    type: 'varchar',
    length: 16,
    default: PostAiModerationSeverity.MEDIUM,
  })
  aiSeverity: PostAiModerationSeverity;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  aiCategories: string[];

  @Column({ type: 'varchar', length: 300 })
  aiSummary: string;

  @Column({ type: 'text' })
  aiExplanation: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  aiModel?: string | null;

  @Column({ type: 'boolean', default: false })
  isTechnicalFallback: boolean;

  @Index()
  @Column({
    type: 'varchar',
    length: 16,
    default: PostModerationReviewStatus.PENDING,
  })
  status: PostModerationReviewStatus;

  @Column({ type: 'uuid', nullable: true })
  reviewedById?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewedById' })
  reviewedBy?: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  adminNote?: string | null;
}
