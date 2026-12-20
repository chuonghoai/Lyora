import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

export enum FriendSuggestionFeedbackAction {
  DISMISSED = 'DISMISSED',
}

@Entity('friend_suggestion_feedback')
@Index('UQ_friend_suggestion_feedback_pair', ['userId', 'targetUserId'], {
  unique: true,
})
@Index('IDX_friend_suggestion_feedback_user_expires', ['userId', 'expiresAt'])
export class FriendSuggestionFeedback extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', name: 'target_user_id' })
  targetUserId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_user_id' })
  targetUser: User;

  @Column({
    type: 'enum',
    enum: FriendSuggestionFeedbackAction,
    default: FriendSuggestionFeedbackAction.DISMISSED,
  })
  action: FriendSuggestionFeedbackAction;

  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt: Date;
}
