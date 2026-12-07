import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { PostFeedbackType } from '../enums/post.enums';
import { Post } from './post.entity';

/** Người xem bấm "Ẩn bài viết này" trên bảng tin. */
@Entity('post_feedback')
@Index('UQ_post_feedback_user_post_type', ['userId', 'postId', 'type'], {
  unique: true,
})
export class PostFeedback extends AbstractBaseEntity {
  @Index('IDX_post_feedback_userId')
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_post_feedback_userId',
  })
  user: User;

  @Column({ type: 'uuid' })
  postId: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'postId',
    foreignKeyConstraintName: 'FK_post_feedback_postId',
  })
  post: Post;

  @Column({
    type: 'enum',
    enum: PostFeedbackType,
    default: PostFeedbackType.HIDE,
  })
  type: PostFeedbackType;
}
