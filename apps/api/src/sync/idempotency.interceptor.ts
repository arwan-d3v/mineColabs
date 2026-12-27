import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { Observable, from, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const MUTATION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Ensures offline-queued mutations carrying `X-Client-Mutation-Id` execute at most once
 * per authenticated user, replaying the original response on retries/duplicates.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthenticatedUser }>();
    const res = http.getResponse<Response>();

    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      return next.handle();
    }

    const rawId = req.headers['x-client-mutation-id'];
    const clientMutationId = Array.isArray(rawId) ? rawId[0]?.trim() : rawId?.trim();
    if (!clientMutationId) {
      return next.handle();
    }

    // Media upload handles clientMutationId directly on MediaAttachment table
    if (req.path?.includes('/media/upload')) {
      return next.handle();
    }

    if (!MUTATION_ID_RE.test(clientMutationId)) {
      throw new BadRequestException('Invalid X-Client-Mutation-Id header format');
    }

    const actor = req.user;
    if (!actor?.id) {
      return next.handle();
    }

    return from(
      this.prisma.clientMutationLog.findUnique({
        where: { clientMutationId },
      }),
    ).pipe(
      mergeMap((existing) => {
        if (existing) {
          if (existing.userId !== actor.id) {
            throw new ConflictException(
              'Client mutation ID belongs to a different operator session',
            );
          }
          res.setHeader('X-Idempotency-Replayed', 'true');
          return of(existing.responseJson ?? { replayed: true });
        }

        return next.handle().pipe(
          mergeMap((data) => {
            const entityId =
              data && typeof data === 'object' && 'id' in (data as Record<string, unknown>)
                ? String((data as Record<string, unknown>).id)
                : null;

            let serializable: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput =
              Prisma.JsonNull;
            if (data !== undefined) {
              try {
                serializable = JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
              } catch {
                serializable = Prisma.JsonNull;
              }
            }

            return from(
              this.prisma.clientMutationLog
                .create({
                  data: {
                    clientMutationId,
                    userId: actor.id,
                    method: req.method.toUpperCase(),
                    path: req.originalUrl || req.path || '',
                    entityId,
                    statusCode: res.statusCode || 200,
                    responseJson: serializable,
                  },
                })
                .catch((err) => {
                  if (
                    err instanceof Prisma.PrismaClientKnownRequestError &&
                    err.code === 'P2002'
                  ) {
                    return null;
                  }
                  throw err;
                }),
            ).pipe(mergeMap(() => of(data)));
          }),
        );
      }),
    );
  }
}
