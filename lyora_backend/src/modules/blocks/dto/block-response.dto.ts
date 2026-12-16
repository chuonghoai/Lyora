import { PaginationMetaDto } from '../../../common/dto/api-response.dto';

export interface BlockStatusResponseDto {
  isBlockedByMe: boolean;
  isBlockedByTarget: boolean;
  isAnyBlocked: boolean;
}

export interface BlockedUserSummaryDto {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  workplace: string | null;
  location: string | null;
}

export interface BlockActionResponseDto {
  blockedUserId: string;
  blockedUser: BlockedUserSummaryDto;
  isBlockedByMe: true;
  isFriend: boolean;
  blockedAt: string;
}

export interface UnblockActionResponseDto {
  unblockedUserId: string;
  isBlockedByMe: false;
}

export interface BlockedUserItemDto {
  id: string;
  blockedUserId: string;
  blockedAt: string;
  isFriend: boolean;
  user: BlockedUserSummaryDto;
}

export interface PaginatedBlockedUsersDto {
  items: BlockedUserItemDto[];
  meta: PaginationMetaDto;
}
