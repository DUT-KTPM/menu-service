import type { UserActor } from '../dto/product-input';
import {
  AccountLockedError,
  DependencyUnavailableError,
  ForbiddenError,
  UnauthorizedError,
} from '../errors/application-errors';
import type {
  IUserAuthGateway,
  UserAuthStatus,
  UserRole,
} from '../ports/user-auth.gateway.interface';

export async function authorizeProductAccess(
  users: IUserAuthGateway,
  actor: UserActor,
  allowedRoles: readonly UserRole[],
): Promise<void> {
  if (!actor || typeof actor.userId !== 'string' || !actor.userId) {
    throw new UnauthorizedError();
  }

  let current: UserAuthStatus | null;
  try {
    current = await users.getAuthStatus(actor.userId);
  } catch {
    // Do not attach upstream errors, which may contain transport credentials.
    throw new DependencyUnavailableError();
  }
  if (current === null) {
    throw new UnauthorizedError();
  }
  if (
    !current ||
    current.id !== actor.userId ||
    !['MANAGER', 'STAFF'].includes(current.role) ||
    !['ACTIVE', 'LOCKED'].includes(current.status)
  ) {
    throw new DependencyUnavailableError();
  }
  if (current.status === 'LOCKED') {
    throw new AccountLockedError();
  }
  if (!allowedRoles.includes(current.role)) {
    throw new ForbiddenError();
  }
}
