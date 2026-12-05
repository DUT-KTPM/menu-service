import { createPublicKey, type KeyObject } from 'node:crypto';
import type { UserAuthStatus } from '../../application/ports/user-auth.gateway.interface';
import { isUserAuthStatusResponse } from '../external-dtos/user-auth-status.dto';

export interface AuthConfiguration {
  publicKey?: KeyObject;
  issuer: string;
  audience: string;
  stub: boolean;
  stubUsers: UserAuthStatus[];
  baseUrl?: string;
  serviceToken?: string;
  timeoutMs: number;
  orderToken?: string;
}

export function readAuthConfiguration(
  input: Record<string, unknown>,
): AuthConfiguration {
  const stubFlag = input.USER_SERVICE_STUB ?? 'false';
  if (stubFlag !== 'true' && stubFlag !== 'false')
    throw new Error('USER_SERVICE_STUB must be true or false');
  const stub = stubFlag === 'true';
  if (stub && input.NODE_ENV === 'production')
    throw new Error('USER_SERVICE_STUB is forbidden in production');
  const optional = (field: string): string | undefined => {
    const value = input[field];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string' || !value.trim())
      throw new Error(field + ' is invalid');
    return value;
  };
  let publicKey: KeyObject | undefined;
  const pem = optional('JWT_PUBLIC_KEY');
  if (pem) {
    try {
      if (!/^-----BEGIN (RSA )?PUBLIC KEY-----/.test(pem)) throw new Error();
      publicKey = createPublicKey(pem.replace(/\\n/g, '\n'));
      if (
        publicKey.asymmetricKeyType !== 'rsa' ||
        (publicKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
      )
        throw new Error();
    } catch {
      throw new Error(
        'JWT_PUBLIC_KEY must be an RSA public key of at least 2048 bits',
      );
    }
  }
  const baseUrl = optional('USER_SERVICE_URL');
  if (baseUrl) {
    try {
      const url = new URL(baseUrl);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
      )
        throw new Error();
    } catch {
      throw new Error(
        'USER_SERVICE_URL must be an HTTP(S) origin without credentials',
      );
    }
  }
  const rawTimeout = input.USER_SERVICE_TIMEOUT_MS ?? '3000';
  const timeoutMs = Number(rawTimeout);
  if (
    !/^\d+$/.test(String(rawTimeout)) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 60000
  )
    throw new Error('USER_SERVICE_TIMEOUT_MS must be in 1..60000');
  let stubUsers: UserAuthStatus[] = [];
  if (stub) {
    try {
      const parsed: unknown = JSON.parse(
        optional('USER_SERVICE_STUB_USERS') ?? '[]',
      );
      if (
        !Array.isArray(parsed) ||
        !parsed.every((user: unknown) =>
          isUserAuthStatusResponse({ data: user }),
        )
      )
        throw new Error();
      stubUsers = parsed as UserAuthStatus[];
      if (new Set(stubUsers.map((user) => user.id)).size !== stubUsers.length)
        throw new Error();
    } catch {
      throw new Error(
        'USER_SERVICE_STUB_USERS must contain unique User auth-status records',
      );
    }
  }
  const serviceToken = optional('USER_SERVICE_TOKEN');
  const orderToken = optional('INTERNAL_ORDER_SERVICE_TOKEN');
  if (
    input.NODE_ENV === 'production' &&
    (!publicKey || !baseUrl || !serviceToken || !orderToken)
  )
    throw new Error(
      'Production requires JWT_PUBLIC_KEY, USER_SERVICE_URL, USER_SERVICE_TOKEN and INTERNAL_ORDER_SERVICE_TOKEN',
    );
  return {
    publicKey,
    issuer: optional('JWT_ISSUER') ?? 'csms-user-service',
    audience: optional('JWT_AUDIENCE') ?? 'csms-api',
    stub,
    stubUsers,
    baseUrl,
    serviceToken,
    timeoutMs,
    orderToken,
  };
}
