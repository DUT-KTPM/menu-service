import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Reflector } from '@nestjs/core';
import { INTERNAL_ROUTE_METADATA } from '../decorators/auth-metadata';
import {
  DependencyUnavailableError,
  ForbiddenError,
  UnauthorizedError,
} from '../../application/errors/application-errors';
import {
  type AuthenticatedRequest,
  singleHeader,
} from './authenticated-request';

export class InternalServiceAuthGuard implements CanActivate {
  constructor(
    private readonly orderToken: string | undefined,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    delete request.caller;
    if (
      !this.reflector.getAllAndOverride<boolean>(INTERNAL_ROUTE_METADATA, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const name = singleHeader(request, 'x-service-name');
    const token = singleHeader(request, 'x-service-token');
    if (!name || !token) throw new UnauthorizedError();
    if (name !== 'order') throw new ForbiddenError();
    if (!this.orderToken) throw new DependencyUnavailableError();
    // Fixed-size digests let timingSafeEqual handle even different token lengths.
    const digest = (value: string) =>
      createHash('sha256').update(value, 'utf8').digest();
    if (!timingSafeEqual(digest(token), digest(this.orderToken)))
      throw new UnauthorizedError();
    request.caller = { serviceName: 'order' };
    return true;
  }
}
