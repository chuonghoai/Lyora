import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { MessageReactionType } from '../enums/message.enums';
import { Message } from './message.entity';

@Entity('message_reactions')
@Index('UQ_message_reactions_msg_user_type', ['messageId', 'userId', 'type'], {
  unique: true,
})
@Index('IDX_message_reactions_msg_updated', ['messageId', 'updatedAt'])
export class MessageReaction extends AbstractBaseEntity {
  @Column({ type: 'uuid', name: 'message_id' })
  messageId: string;

  @ManyToOne(() => Message, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'message_id' })
  message?: Message;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 16 })
  type: MessageReactionType;

  @Column({ type: 'integer', default: 1 })
  count: number;
}
