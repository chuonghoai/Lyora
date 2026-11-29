import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { PostReactionType } from '../enums/post.enums';
import { PostComment } from './post-comment.entity';

@Entity('post_comment_reactions')
@Index(['commentId', 'userId'], { unique: true })
@Index(['commentId', 'type', 'createdAt'])
export class PostCommentReaction extends AbstractBaseEntity {
  @Column({ type: 'uuid' })
  commentId: string;

  @ManyToOne(() => PostComment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'commentId' })
  comment: PostComment;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({
    type: 'enum',
    enum: PostReactionType,
    default: PostReactionType.LIKE,
  })
  type: PostReactionType;
}
