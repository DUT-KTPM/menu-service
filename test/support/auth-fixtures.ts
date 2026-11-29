import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { sign, type JwtPayload } from 'jsonwebtoken';

// Keys and service credentials exist only in memory for this test process.
export const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const publicPem = keys.publicKey
  .export({ format: 'pem', type: 'spki' })
  .toString();
export const userId = '4a76da5b-5465-41e4-8e68-6e3f20424e43';
export const otherId = '576d3bab-3730-4d46-9fa1-b2d2ee303c07';
export const serviceToken = randomBytes(32).toString('hex');
export const orderToken = randomBytes(32).toString('hex');
export const activeUser = {
  id: userId,
  role: 'MANAGER' as const,
  status: 'ACTIVE' as const,
};

export function token(overrides: JwtPayload = {}): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: userId,
    iss: 'csms-user-service',
    aud: 'csms-api',
    iat,
    exp: iat + 1800,
    ...overrides,
  };
  for (const key of Object.keys(payload)) {
    if (payload[key] === undefined) delete payload[key];
  }
  return sign(payload, keys.privateKey, { algorithm: 'RS256' });
}

export const authEnvironmentNames = [
  'JWT_PUBLIC_KEY',
  'JWT_ISSUER',
  'JWT_AUDIENCE',
  'USER_SERVICE_STUB',
  'USER_SERVICE_STUB_USERS',
  'USER_SERVICE_URL',
  'USER_SERVICE_TOKEN',
  'USER_SERVICE_TIMEOUT_MS',
  'INTERNAL_ORDER_SERVICE_TOKEN',
];
