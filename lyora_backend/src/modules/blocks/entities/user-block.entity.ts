import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

@Entity('user_blocks')
@Check(`"blocker_id" != "blocked_id"`)
@Index('IDX_user_blocks_blocker_id', ['blockerId'])
@Index('IDX_user_blocks_blocked_id', ['blockedId'])
export class UserBlock extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'blocker_id' })
  blockerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_id' })
  blocker: User;

  @Column({ type: 'uuid', name: 'blocked_id' })
  blockedId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_id' })
  blocked: User;
}
