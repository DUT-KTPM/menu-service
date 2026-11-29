import type { Request } from 'express';
import type { UserAuthStatus } from '../../application/ports/user-auth.gateway.interface';

export interface AuthenticatedRequest extends Request {
  user?: UserAuthStatus;
  caller?: { readonly serviceName: string };
}

/** Reject ambiguous duplicate credentials instead of trusting a proxy's joining rules. */
export function singleHeader(
  request: Request,
  name: string,
): string | undefined {
  let count = 0;
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    if (request.rawHeaders[i].toLowerCase() === name) count++;
  }
  const value = request.headers[name];
  return count === 1 && typeof value === 'string' && value.length > 0
    ? value
    : undefined;
}
