import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { PostMediaItem } from '../interfaces/post-media.interface';
import { Post } from './post.entity';

@Entity('post_comments')
export class PostComment extends AbstractBaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  postId: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post: Post;

  @Column({ type: 'uuid' })
  authorId: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  parentId?: string | null;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  media?: PostMediaItem | null;

  @Column({ type: 'int', default: 0 })
  reactionsCount: number;
}
