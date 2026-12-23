import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PaginationMetaDto } from '../../../common/dto/api-response.dto';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { Post } from '../../posts/entities/post.entity';
import { ViolationWarningsQueryDto } from '../dto/violation-warnings.dto';
import { ViolationWarning } from '../entities/violation-warning.entity';
import {
  ReportAction,
  ReportReason,
  ReportTargetType,
} from '../enums/report.enums';
import type {
  PaginatedViolationWarnings,
  ViolationWarningResponse,
} from '../interfaces/report.interface';

export interface CreateViolationWarningParams {
  userId: string;
  targetType: ReportTargetType;
  postId: string | null;
  postExcerpt: string | null;
  action: ReportAction;
  accountLocked: boolean;
  reasons: ReportReason[];
  note: string;
  issuedById: string;
}

export function toWarningExcerpt(
  content: string | null | undefined,
): string | null {
  const normalized = (content ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return null;
  return normalized.length <= 160
    ? normalized
    : `${normalized.slice(0, 157)}...`;
}

/** Danh sách cảnh cáo vi phạm mà người dùng đã nhận (chỉ chính chủ xem được). */
@Injectable()
export class ViolationWarningsService {
  constructor(
    @InjectRepository(ViolationWarning)
    private readonly warningRepository: Repository<ViolationWarning>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
  ) {}

  async create(
    params: CreateViolationWarningParams,
  ): Promise<ViolationWarning> {
    return this.warningRepository.save(
      this.warningRepository.create({
        ...params,
        reasons: [...new Set(params.reasons)],
        readAt: null,
      }),
    );
  }

  async list(
    currentUser: AuthenticatedUser,
    query: ViolationWarningsQueryDto,
  ): Promise<PaginatedViolationWarnings> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 10, 50);
    const [rows, total] = await this.warningRepository.findAndCount({
      where: {
        userId: currentUser.id,
        ...(query.status === 'UNREAD' ? { readAt: IsNull() } : {}),
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const postIds = [
      ...new Set(
        rows.map((row) => row.postId).filter((id): id is string => !!id),
      ),
    ];
    const posts =
      postIds.length > 0
        ? await this.postRepository.find({
            select: { id: true, moderationStatus: true, authorId: true },
            where: { id: In(postIds) },
          })
        : [];
    const postMap = new Map(posts.map((post) => [post.id, post]));

    return {
      items: rows.map((row) => this.toResponse(row, postMap)),
      meta: new PaginationMetaDto(page, limit, total),
    };
  }

  async countUnread(
    currentUser: AuthenticatedUser,
  ): Promise<{ unreadCount: number }> {
    const unreadCount = await this.warningRepository.count({
      where: { userId: currentUser.id, readAt: IsNull() },
    });
    return { unreadCount };
  }

  async markRead(
    currentUser: AuthenticatedUser,
    id: string,
  ): Promise<{ id: string; isRead: true }> {
    const warning = await this.warningRepository.findOne({
      where: { id, userId: currentUser.id },
    });
    if (!warning) {
      throw new NotFoundException('Không tìm thấy cảnh cáo');
    }
    if (!warning.readAt) {
      warning.readAt = new Date();
      await this.warningRepository.save(warning);
    }
    return { id: warning.id, isRead: true };
  }

  async markAllRead(
    currentUser: AuthenticatedUser,
  ): Promise<{ updated: number }> {
    const result = await this.warningRepository.update(
      { userId: currentUser.id, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { updated: result.affected ?? 0 };
  }

  private toResponse(
    row: ViolationWarning,
    postMap: Map<string, Post>,
  ): ViolationWarningResponse {
    const post = row.postId ? postMap.get(row.postId) : undefined;
    return {
      id: row.id,
      targetType: row.targetType,
      action: row.action,
      accountLocked: row.accountLocked,
      reasons: row.reasons ?? [],
      note: row.note,
      isRead: Boolean(row.readAt),
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      post: row.postId
        ? {
            id: row.postId,
            excerpt: row.postExcerpt ?? null,
            moderationStatus: post?.moderationStatus ?? null,
            isAvailable: Boolean(post),
          }
        : null,
    };
  }
}
