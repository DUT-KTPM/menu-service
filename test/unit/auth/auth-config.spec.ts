import { generateKeyPairSync } from 'node:crypto';
import { readAuthConfiguration } from '../../../src/infrastructure/config/auth.config';
import {
  activeUser,
  orderToken,
  publicPem,
  serviceToken,
} from '../../support/auth-fixtures';

describe('auth configuration', () => {
  it('defaults to no stub and leaves health independent of auth credentials', () => {
    expect(readAuthConfiguration({})).toMatchObject({
      stub: false,
      stubUsers: [],
      issuer: 'csms-user-service',
      audience: 'csms-api',
      timeoutMs: 3000,
    });
  });
  it.each(['TRUE', '1', 'yes', '', true])(
    'rejects ambiguous stub flag %s',
    (flag) => {
      expect(() => readAuthConfiguration({ USER_SERVICE_STUB: flag })).toThrow(
        'USER_SERVICE_STUB',
      );
    },
  );
  it('forbids the stub in production before any other configuration', () => {
    expect(() =>
      readAuthConfiguration({
        NODE_ENV: 'production',
        USER_SERVICE_STUB: 'true',
      }),
    ).toThrow('forbidden in production');
  });
  it('requires production credentials', () => {
    expect(() => readAuthConfiguration({ NODE_ENV: 'production' })).toThrow(
      'Production requires',
    );
    expect(
      readAuthConfiguration({
        NODE_ENV: 'production',
        JWT_PUBLIC_KEY: publicPem,
        USER_SERVICE_URL: 'http://user-service:3001',
        USER_SERVICE_TOKEN: serviceToken,
        INTERNAL_ORDER_SERVICE_TOKEN: orderToken,
      }).stub,
    ).toBe(false);
  });
  it('accepts escaped PEM newlines and configurable issuer/audience', () => {
    expect(
      readAuthConfiguration({
        JWT_PUBLIC_KEY: publicPem.replace(/\n/g, '\\n'),
        JWT_ISSUER: 'issuer',
        JWT_AUDIENCE: 'audience',
      }),
    ).toMatchObject({
      publicKey: expect.anything(),
      issuer: 'issuer',
      audience: 'audience',
    });
  });
  it('rejects invalid or private key input with a redacted error', () => {
    const secret = 'sensitive-not-a-key';
    expect(() => readAuthConfiguration({ JWT_PUBLIC_KEY: secret })).toThrow(
      'JWT_PUBLIC_KEY must be an RSA public key',
    );
    try {
      readAuthConfiguration({ JWT_PUBLIC_KEY: secret });
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
    expect(() =>
      readAuthConfiguration({ JWT_PUBLIC_KEY: '-----BEGIN PRIVATE KEY-----' }),
    ).toThrow('JWT_PUBLIC_KEY');
  });
  it('rejects EC keys and RSA keys shorter than 2048 bits', () => {
    for (const key of [
      generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey,
      generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey,
    ]) {
      expect(() =>
        readAuthConfiguration({
          JWT_PUBLIC_KEY: key
            .export({ format: 'pem', type: 'spki' })
            .toString(),
        }),
      ).toThrow('JWT_PUBLIC_KEY');
    }
  });
  it.each(['0', '-1', '60001', 'NaN', '1.5', ''])(
    'rejects timeout %s',
    (value) => {
      expect(() =>
        readAuthConfiguration({ USER_SERVICE_TIMEOUT_MS: value }),
      ).toThrow('USER_SERVICE_TIMEOUT_MS');
    },
  );
  it.each([
    'file:///local',
    'http://user:password@example.invalid',
    'http://example.invalid/path',
    'http://example.invalid/?token=x',
    'http://example.invalid/#fragment',
  ])('rejects unsafe User origin %s', (value) => {
    expect(() => readAuthConfiguration({ USER_SERVICE_URL: value })).toThrow(
      'USER_SERVICE_URL',
    );
  });
  it('accepts only explicit unique contract-shaped stub users', () => {
    expect(
      readAuthConfiguration({
        USER_SERVICE_STUB: 'true',
        USER_SERVICE_STUB_USERS: JSON.stringify([activeUser]),
      }).stubUsers,
    ).toEqual([activeUser]);
    for (const users of [
      '{}',
      '{',
      JSON.stringify([activeUser, activeUser]),
      JSON.stringify([{ ...activeUser, role: 'ADMIN' }]),
      JSON.stringify([{ ...activeUser, extra: true }]),
    ]) {
      expect(() =>
        readAuthConfiguration({
          USER_SERVICE_STUB: 'true',
          USER_SERVICE_STUB_USERS: users,
        }),
      ).toThrow('USER_SERVICE_STUB_USERS');
    }
  });
  it('ignores stub data when stub mode is disabled', () => {
    expect(
      readAuthConfiguration({ USER_SERVICE_STUB_USERS: 'invalid' }).stubUsers,
    ).toEqual([]);
  });
});
