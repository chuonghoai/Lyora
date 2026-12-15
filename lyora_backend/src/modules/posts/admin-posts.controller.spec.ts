import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { PaginationMetaDto } from '../../common/dto/api-response.dto';
import { TransformResponseInterceptor } from '../../common/interceptors/transform.interceptor';
import { AdminPostsController } from './admin-posts.controller';
import { AdminTopLikedPostsQueryDto } from './dto/admin-top-liked-posts-query.dto';
import type { AdminTopLikedPostsResponse } from './interfaces/admin-post.interface';
import { AdminPostsService } from './services/admin-posts.service';

describe('AdminPostsController (Top Liked Response Envelope)', () => {
  it('preserves month, summary, items, and meta when passing through TransformResponseInterceptor', async () => {
    const payload: AdminTopLikedPostsResponse = {
      month: '2026-12',
      summary: {
        totalMonthlyReactions: 25,
        rankedPostsCount: 1,
      },
      items: [],
      meta: new PaginationMetaDto(1, 5, 1),
    };

    const getTopLikedPosts = jest.fn().mockResolvedValue(payload);
    const controller = new AdminPostsController({
      getTopLikedPosts,
    } as unknown as AdminPostsService);

    const response = await controller.getTopLikedPosts(
      new AdminTopLikedPostsQueryDto(),
    );

    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new TransformResponseInterceptor(reflector);
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;

    const transformed = await lastValueFrom(
      interceptor.intercept(context, {
        handle: () => of(response),
      }),
    );

    expect(transformed.success).toBe(true);
    expect(transformed.data).toEqual(payload);
    expect(transformed.meta).toEqual(payload.meta);
  });
});
