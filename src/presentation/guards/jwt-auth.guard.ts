import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { KeyObject } from 'node:crypto';
import { Reflector } from '@nestjs/core';
import {
  INTERNAL_ROUTE_METADATA,
  PUBLIC_ROUTE_METADATA,
} from '../decorators/auth-metadata';
import { verify } from 'jsonwebtoken';
import { isUUID } from 'class-validator';
import {
  AccountLockedError,
  DependencyUnavailableError,
  UnauthorizedError,
} from '../../application/errors/application-errors';
import type {
  IUserAuthGateway,
  UserAuthStatus,
} from '../../application/ports/user-auth.gateway.interface';
import {
  type AuthenticatedRequest,
  singleHeader,
} from './authenticated-request';

export interface JwtVerificationOptions {
  readonly publicKey?: KeyObject;
  readonly issuer: string;
  readonly audience: string;
}

export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly options: JwtVerificationOptions,
    private readonly users: IUserAuthGateway,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    delete request.user;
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
    const header = singleHeader(request, 'authorization');
    const match =
      header &&
      /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
    if (!match) throw new UnauthorizedError();
    if (!this.options.publicKey) throw new DependencyUnavailableError();
    let userId: string;
    try {
      const payload = verify(match[1], this.options.publicKey, {
        algorithms: ['RS256'],
        issuer: this.options.issuer,
        audience: this.options.audience,
        maxAge: 1800,
      });
      const now = Math.floor(Date.now() / 1000);
      if (
        typeof payload === 'string' ||
        typeof payload.sub !== 'string' ||
        !isUUID(payload.sub) ||
        !Number.isSafeInteger(payload.iat) ||
        !Number.isSafeInteger(payload.exp) ||
        payload.iat! > now ||
        payload.exp! <= payload.iat! ||
        payload.exp! - payload.iat! > 1800
      )
        throw new Error();
      userId = payload.sub;
    } catch {
      throw new UnauthorizedError();
    }
    let current: UserAuthStatus | null;
    try {
      current = await this.users.getAuthStatus(userId);
    } catch {
      throw new DependencyUnavailableError();
    }
    if (current === null) throw new UnauthorizedError();
    if (
      !current ||
      current.id !== userId ||
      !['MANAGER', 'STAFF'].includes(current.role) ||
      !['ACTIVE', 'LOCKED'].includes(current.status)
    )
      throw new DependencyUnavailableError();
    if (current.status === 'LOCKED') throw new AccountLockedError();
    request.user = {
      id: current.id,
      role: current.role,
      status: current.status,
    };
    return true;
  }
}
