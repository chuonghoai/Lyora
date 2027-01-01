import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

@Entity('user_follows')
@Check(`"follower_id" != "following_id"`)
@Index('IDX_user_follows_follower_id', ['followerId'])
@Index('IDX_user_follows_following_id', ['followingId'])
export class UserFollow extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'follower_id' })
  followerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'follower_id' })
  follower: User;

  @Column({ type: 'uuid', name: 'following_id' })
  followingId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'following_id' })
  following: User;
}
