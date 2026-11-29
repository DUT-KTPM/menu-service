import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ForbiddenError,
  UnauthorizedError,
} from '../../application/errors/application-errors';
import type { UserRole } from '../../application/ports/user-auth.gateway.interface';
import type { AuthenticatedRequest } from './authenticated-request';
import {
  INTERNAL_ROUTE_METADATA,
  PUBLIC_ROUTE_METADATA,
} from '../decorators/auth-metadata';

export const ROLES_METADATA = 'menu:allowed-roles';

export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(
        PUBLIC_ROUTE_METADATA,
        targets,
      ) ||
      this.reflector.getAllAndOverride<boolean>(
        INTERNAL_ROUTE_METADATA,
        targets,
      )
    )
      return true;
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedError();
    const roles = this.reflector.getAllAndOverride<readonly UserRole[]>(
      ROLES_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!roles?.length || !roles.includes(user.role))
      throw new ForbiddenError();
    return true;
  }
}
