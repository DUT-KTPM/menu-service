import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { verify, type JwtPayload } from 'jsonwebtoken';

const root = resolve(__dirname, '../..');
const cache = join(root, '.cache');
const createdDirectories: string[] = [];

interface Credentials {
  token: string;
  publicKey: string;
  keyDirectory: string;
}

function run(args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  return spawnSync(
    process.execPath,
    [join(root, 'scripts/dev-jwt.mjs'), ...args],
    {
      cwd: root,
      encoding: 'utf8',
      // Do not inherit credentials, preload hooks, or dotenv options.
      env: { SystemRoot: process.env.SystemRoot, NODE_ENV: 'test', ...env },
    },
  );
}

function generate(args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  const result = run(args, env);
  expect(result.status).toBe(0);
  expect(result.stderr).toBe('');
  const credentials = JSON.parse(result.stdout) as Credentials;
  createdDirectories.push(credentials.keyDirectory);
  return credentials;
}

function artifacts() {
  return existsSync(cache) ? readdirSync(cache).sort() : [];
}

describe('development JWT CLI (offline)', () => {
  afterEach(() => {
    for (const directory of createdDirectories.splice(0)) {
      // Check the absolute deletion target before removing generated artifacts.
      expect(dirname(directory)).toBe(cache);
      expect(basename(directory)).toMatch(/^dev-jwt-/);
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('signs a verifiable RS256 JWT with env claims and ignored matching PEM files', () => {
    const before = Math.floor(Date.now() / 1000);
    const credentials = generate([], {
      JWT_ISSUER: 'csms-user-service',
      JWT_AUDIENCE: 'csms-api',
    });
    const payload = verify(credentials.token, credentials.publicKey, {
      algorithms: ['RS256'],
      issuer: 'csms-user-service',
      audience: 'csms-api',
      complete: true,
    });
    expect(payload.header).toMatchObject({ alg: 'RS256', typ: 'JWT' });
    const claims = payload.payload as JwtPayload;
    expect(claims).toEqual({
      iss: 'csms-user-service',
      aud: 'csms-api',
      sub: '4a76da5b-5465-41e4-8e68-6e3f20424e43',
      iat: expect.any(Number),
      exp: claims.iat! + 1800,
    });
    expect(claims.iat).toBeGreaterThanOrEqual(before);
    expect(claims.iat).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
    expect(() =>
      verify(credentials.token, credentials.publicKey, {
        algorithms: ['RS256'],
        clockTimestamp: claims.exp,
      }),
    ).toThrow('jwt expired');

    const privatePath = join(credentials.keyDirectory, 'private.pem');
    const publicPath = join(credentials.keyDirectory, 'public.pem');
    const privateKey = createPrivateKey(readFileSync(privatePath));
    expect(privateKey.asymmetricKeyType).toBe('rsa');
    expect(
      privateKey.asymmetricKeyDetails?.modulusLength,
    ).toBeGreaterThanOrEqual(2048);
    expect(
      createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }),
    ).toBe(credentials.publicKey);
    expect(readFileSync(publicPath, 'utf8')).toBe(credentials.publicKey);
    expect(Object.keys(credentials).sort()).toEqual([
      'keyDirectory',
      'publicKey',
      'token',
    ]);
    const ignored = spawnSync(
      'git',
      ['check-ignore', '--', privatePath, publicPath],
      {
        cwd: root,
        encoding: 'utf8',
      },
    );
    expect(ignored.status).toBe(0);
    expect(ignored.stdout.trim().split(/\r?\n/)).toHaveLength(2);
  });

  it('accepts CLI overrides and generates fresh keys without replacing earlier files', () => {
    const args = ['--issuer', 'local-issuer', '--audience', 'local-audience'];
    const first = generate(args, {
      JWT_ISSUER: 'other',
      JWT_AUDIENCE: 'other',
    });
    const second = generate(args);
    expect(first.keyDirectory).not.toBe(second.keyDirectory);
    expect(first.publicKey).not.toBe(second.publicKey);
    expect(existsSync(join(first.keyDirectory, 'private.pem'))).toBe(true);
    expect(
      verify(first.token, first.publicKey, {
        algorithms: ['RS256'],
        issuer: 'local-issuer',
        audience: 'local-audience',
      }),
    ).toMatchObject({ iss: 'local-issuer', aud: 'local-audience' });
  });

  it.each(['production', ' PRODUCTION '])(
    'refuses %s before writing keys or printing credentials',
    (mode) => {
      const before = artifacts();
      const result = run(['--issuer', 'local', '--audience', 'local'], {
        NODE_ENV: mode,
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain('forbidden');
      expect(artifacts()).toEqual(before);
    },
  );

  it.each([
    { args: [], env: {} },
    { args: [], env: { JWT_ISSUER: 'issuer' } },
    { args: [], env: { JWT_ISSUER: ' ', JWT_AUDIENCE: 'audience' } },
    { args: ['--issuer', 'issuer', '--audience', ''], env: {} },
    { args: ['--issuer'], env: {} },
    { args: ['--unknown', 'secret-value'], env: {} },
  ])(
    'rejects missing/invalid options without generating artifacts (%#)',
    ({ args, env }) => {
      const before = artifacts();
      const result = run(args, env);
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain('Usage:');
      expect(result.stderr).not.toContain('secret-value');
      expect(artifacts()).toEqual(before);
    },
  );
});
