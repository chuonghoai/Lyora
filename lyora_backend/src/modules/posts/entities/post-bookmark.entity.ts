import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { Post } from './post.entity';

/** Bài viết người dùng đã bấm "Lưu bài viết". Bỏ lưu thì xóa hẳn bản ghi. */
@Entity('post_bookmarks')
@Index('UQ_post_bookmarks_user_post', ['userId', 'postId'], { unique: true })
@Index('IDX_post_bookmarks_userId_createdAt', ['userId', 'createdAt'])
export class PostBookmark extends AbstractBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_post_bookmarks_userId',
  })
  user: User;

  @Index('IDX_post_bookmarks_postId')
  @Column({ type: 'uuid' })
  postId: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'postId',
    foreignKeyConstraintName: 'FK_post_bookmarks_postId',
  })
  post: Post;
}
