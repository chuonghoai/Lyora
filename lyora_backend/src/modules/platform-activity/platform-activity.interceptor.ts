import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  Optional,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { PlatformActivityService } from './platform-activity.service';

interface RequestWithUser extends Request {
  user?: { id?: string };
}

const IGNORED_PATH_PREFIXES = ['/health', '/admin/system/platform-activity'];

@Injectable()
export class PlatformActivityInterceptor implements NestInterceptor {
  constructor(
    @Optional()
    private readonly platformActivityService?: PlatformActivityService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (
      !this.platformActivityService ||
      context.getType<'http' | 'ws' | 'rpc'>() !== 'http'
    ) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const path = (request.originalUrl || request.url || '').split('?')[0];
    if (
      request.method === 'OPTIONS' ||
      IGNORED_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))
    ) {
      return next.handle();
    }

    this.platformActivityService.recordHttpRequestStart();

    return next.handle().pipe(
      finalize(() => {
        const userId = request.user?.id?.trim();
        const actorKey = userId
          ? `user:${userId}`
          : request.ip
            ? `anon:${request.ip}`
            : null;
        this.platformActivityService?.recordHttpRequestEnd(actorKey);
      }),
    );
  }
}
