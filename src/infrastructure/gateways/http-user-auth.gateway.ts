import { DependencyUnavailableError } from '../../application/errors/application-errors';
import type {
  IUserAuthGateway,
  UserAuthStatus,
} from '../../application/ports/user-auth.gateway.interface';
import { isUUID } from 'class-validator';
import {
  isUserAuthStatusResponse,
  isUserNotFoundResponse,
} from '../external-dtos/user-auth-status.dto';

export interface UserServiceOptions {
  readonly baseUrl?: string;
  readonly serviceToken?: string;
  readonly timeoutMs: number;
}

export class HttpUserAuthGateway implements IUserAuthGateway {
  constructor(
    private readonly options: UserServiceOptions,
    private readonly request: typeof fetch = fetch,
  ) {}

  async getAuthStatus(userId: string): Promise<UserAuthStatus | null> {
    const { baseUrl, serviceToken, timeoutMs } = this.options;
    if (!baseUrl || !serviceToken || !isUUID(userId))
      throw new DependencyUnavailableError();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await this.request(
        new URL(
          `/internal/users/${encodeURIComponent(userId)}/auth-status`,
          baseUrl,
        ),
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'X-Service-Name': 'menu',
            'X-Service-Token': serviceToken,
          },
          signal: controller.signal,
          redirect: 'error',
        },
      );
      if (response.status !== 200 && response.status !== 404)
        throw new DependencyUnavailableError();
      const body: unknown = await response.json();
      if (response.status === 404 && isUserNotFoundResponse(body)) return null;
      if (
        response.status !== 200 ||
        !isUserAuthStatusResponse(body) ||
        body.data.id !== userId
      )
        throw new DependencyUnavailableError();
      return {
        id: body.data.id,
        role: body.data.role,
        status: body.data.status,
      };
    } catch {
      // Never propagate fetch errors, upstream bodies, headers or credentials.
      throw new DependencyUnavailableError();
    } finally {
      clearTimeout(timer);
    }
  }
}
