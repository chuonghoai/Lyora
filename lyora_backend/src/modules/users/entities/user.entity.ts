import { Column, Entity, Index } from 'typeorm';
import { AbstractBaseEntity } from '../../../common/entities/base.entity';
import { UserRole } from '../../../common/enums/role.enum';

export enum UserProfileInterestStatus {
  PENDING = 'PENDING',
  DONE = 'DONE',
  SKIPPED = 'SKIPPED',
  FAILED = 'FAILED',
}

@Entity('users')
export class User extends AbstractBaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 150 })
  fullName: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNumber?: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  bio?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  location?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverUrl?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  hometown?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  workplace?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  education?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  website?: string | null;

  @Index()
  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.CLIENT,
  })
  role: UserRole;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Index()
  @Column({ type: 'boolean', default: false })
  isOnline: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lockReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lockedAt?: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarViolationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  avatarViolationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  avatarViolationFlaggedById?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarViolationEvidenceUrl?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverViolationReason?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  coverViolationFlaggedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  coverViolationFlaggedById?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverViolationEvidenceUrl?: string | null;

  /** Tọa độ làm tròn ~1 km (opt-in); select: false để không bao giờ rò rỉ qua query thông thường. */
  @Column({
    type: 'double precision',
    name: 'geo_lat',
    nullable: true,
    select: false,
  })
  geoLat?: number | null;

  @Column({
    type: 'double precision',
    name: 'geo_lng',
    nullable: true,
    select: false,
  })
  geoLng?: number | null;

  @Index()
  @Column({
    type: 'varchar',
    length: 80,
    name: 'geo_city_slug',
    nullable: true,
  })
  geoCitySlug?: string | null;

  @Column({ type: 'timestamptz', name: 'geo_updated_at', nullable: true })
  geoUpdatedAt?: Date | null;

  @Index()
  @Column({ type: 'boolean', name: 'is_nearby_discoverable', default: false })
  isNearbyDiscoverable: boolean;

  @Column({
    type: 'text',
    array: true,
    name: 'profile_interest_topics',
    default: () => "'{}'",
  })
  profileInterestTopics: string[];

  @Column({
    type: 'text',
    array: true,
    name: 'profile_org_tags',
    default: () => "'{}'",
  })
  profileOrgTags: string[];

  @Index()
  @Column({
    type: 'enum',
    enum: UserProfileInterestStatus,
    enumName: 'users_profile_interest_status_enum',
    name: 'profile_interest_status',
    default: UserProfileInterestStatus.PENDING,
  })
  profileInterestStatus: UserProfileInterestStatus;

  @Column({
    type: 'varchar',
    length: 64,
    name: 'profile_interest_hash',
    nullable: true,
  })
  profileInterestHash?: string | null;

  @Column({ type: 'int', name: 'profile_interest_attempts', default: 0 })
  profileInterestAttempts: number;
}
