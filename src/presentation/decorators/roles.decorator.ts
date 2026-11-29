import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../application/ports/user-auth.gateway.interface';
import { ROLES_METADATA } from '../guards/roles.guard';

/** Global guards enforce this exact allowlist after authentication. */
export function Roles(...roles: UserRole[]) {
  return SetMetadata(ROLES_METADATA, roles);
}
