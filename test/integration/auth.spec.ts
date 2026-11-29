import {
  Controller,
  Get,
  INestApplication,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sign } from 'jsonwebtoken';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApplication } from '../../src/create-application';
import { Roles } from '../../src/presentation/decorators/roles.decorator';
import { InternalServiceAuth } from '../../src/presentation/decorators/internal-service-auth.decorator';
import type { AuthenticatedRequest } from '../../src/presentation/guards/authenticated-request';
import {
  activeUser,
  authEnvironmentNames,
  keys,
  orderToken,
  otherId,
  publicPem,
  serviceToken,
  token,
} from '../support/auth-fixtures';

// These routes exercise the official access matrix, not product business behavior.
// They are registered exclusively in this testing module, never in AppModule.
@Controller()
class AuthProbeController {
  @Get('api/products')
  @Roles('MANAGER', 'STAFF')
  list(@Req() req: AuthenticatedRequest) {
    return { data: req.user };
  }
  @Get('api/products/:id')
  @Roles('MANAGER', 'STAFF')
  detail() {
    return { data: 'authorized' };
  }
  @Post('api/products')
  @Roles('MANAGER')
  create() {
    return { data: 'authorized' };
  }
  @Patch('api/products/:id')
  @Roles('MANAGER')
  update() {
    return { data: 'authorized' };
  }
  @Patch('api/products/:id/status')
  @Roles('MANAGER')
  status() {
    return { data: 'authorized' };
  }
  @Get('__test/staff')
  @Roles('STAFF')
  staffOnly() {
    return { data: 'authorized' };
  }
  @Get('__test/missing-role')
  missingRole() {
    return { data: 'must never be reached' };
  }
  @Get('internal/products/:id')
  @InternalServiceAuth()
  internal(@Req() req: AuthenticatedRequest) {
    return { data: req.caller };
  }
}

describe('authentication HTTP boundary with composition-root providers', () => {
  let app: INestApplication;
  let http: jest.SpiedFunction<typeof fetch>;
  const original = { ...process.env };
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_ENABLED = 'false';
    for (const name of authEnvironmentNames) delete process.env[name];
    Object.assign(process.env, {
      JWT_PUBLIC_KEY: publicPem,
      USER_SERVICE_URL: 'http://user-service.invalid:3001',
      USER_SERVICE_TOKEN: serviceToken,
      INTERNAL_ORDER_SERVICE_TOKEN: orderToken,
      USER_SERVICE_TIMEOUT_MS: '25',
    });
    // Every outbound request is intercepted; there is no live User service or DB.
    http = jest.spyOn(globalThis, 'fetch');
    const module = await Test.createTestingModule({
      imports: [await AppModule.register()],
      controllers: [AuthProbeController],
    }).compile();
    app = module.createNestApplication();
    configureApplication(app);
    await app.init();
  });
  beforeEach(() =>
    http
      .mockReset()
      .mockImplementation(
        async () => new Response(JSON.stringify({ data: activeUser })),
      ),
  );
  afterAll(async () => {
    await app?.close();
    http?.mockRestore();
    process.env = original;
  });

  function get(accessToken = token()) {
    return request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', `Bearer ${accessToken}`);
  }
  async function expectError(
    response: PromiseLike<request.Response>,
    status: number,
    code: string,
  ) {
    const result = await response;
    expect(result.status).toBe(status);
    expect(result.body.error).toEqual({
      code,
      message: expect.any(String),
      details: null,
    });
    expect(Object.keys(result.body)).toEqual(['error']);
  }

  it('accepts a valid RS256 token and retrieves the current role, ignoring role claims/headers', async () => {
    const result = await get(token({ role: 'STAFF' }))
      .set('X-Role', 'STAFF')
      .expect(200);
    expect(result.body.data).toEqual(activeUser);
    expect(http).toHaveBeenCalledTimes(1);
    expect(http.mock.calls[0][1]?.headers).toMatchObject({
      'X-Service-Name': 'menu',
      'X-Service-Token': serviceToken,
    });
  });
  it.each([
    undefined,
    '',
    'Basic abc',
    'Bearer',
    'Bearer malformed',
    'Bearer a.b.c, Bearer d.e.f',
  ])('rejects missing or malformed Authorization %s', async (header) => {
    const call = request(app.getHttpServer()).get('/api/products');
    if (header !== undefined) call.set('Authorization', header);
    await expectError(call, 401, 'UNAUTHORIZED');
    expect(http).not.toHaveBeenCalled();
  });
  it('rejects duplicate Authorization headers', async () => {
    await expectError(
      request(app.getHttpServer())
        .get('/api/products')
        .set('Authorization', [
          `Bearer ${token()}`,
          `Bearer ${token()}`,
        ] as unknown as string),
      401,
      'UNAUTHORIZED',
    );
    expect(http).not.toHaveBeenCalled();
  });
  it.each([
    [
      'expired',
      () => {
        const now = Math.floor(Date.now() / 1000);
        return token({ iat: now - 1801, exp: now - 1 });
      },
    ],
    ['wrong issuer', () => token({ iss: 'wrong' })],
    ['wrong audience', () => token({ aud: 'wrong' })],
    ['missing sub', () => token({ sub: undefined })],
    ['invalid sub', () => token({ sub: 'not-a-uuid' })],
    ['missing expiry', () => token({ exp: undefined })],
    [
      'lifetime over 30 minutes',
      () => token({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ],
    [
      'future iat',
      () => {
        const now = Math.floor(Date.now() / 1000);
        return token({ iat: now + 60, exp: now + 1860 });
      },
    ],
    [
      'not active yet',
      () => token({ nbf: Math.floor(Date.now() / 1000) + 60 }),
    ],
    [
      'wrong signature',
      () => {
        const value = token();
        const parts = value.split('.');
        parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
        return parts.join('.');
      },
    ],
    [
      'HS256',
      () =>
        sign({ sub: activeUser.id }, serviceToken, {
          algorithm: 'HS256',
          expiresIn: 1800,
          issuer: 'csms-user-service',
          audience: 'csms-api',
        }),
    ],
    ['none', () => sign({ sub: activeUser.id }, '', { algorithm: 'none' })],
    [
      'RS512',
      () =>
        sign({ sub: activeUser.id }, keys.privateKey, {
          algorithm: 'RS512',
          expiresIn: 1800,
          issuer: 'csms-user-service',
          audience: 'csms-api',
        }),
    ],
    [
      'missing iat',
      () =>
        sign(
          {
            sub: activeUser.id,
            exp: Math.floor(Date.now() / 1000) + 1800,
            iss: 'csms-user-service',
            aud: 'csms-api',
          },
          keys.privateKey,
          { algorithm: 'RS256', noTimestamp: true },
        ),
    ],
  ] as const)(
    'rejects %s before contacting User',
    async (_label, makeToken) => {
      await expectError(get(makeToken()), 401, 'UNAUTHORIZED');
      expect(http).not.toHaveBeenCalled();
    },
  );
  it.each(['MANAGER', 'STAFF'] as const)(
    'allows %s to read both product endpoints',
    async (role) => {
      http.mockImplementation(
        async () =>
          new Response(JSON.stringify({ data: { ...activeUser, role } })),
      );
      await get().expect(200);
      await request(app.getHttpServer())
        .get(`/api/products/${otherId}`)
        .set('Authorization', `Bearer ${token()}`)
        .expect(200);
    },
  );
  it.each([
    '/api/products',
    `/api/products/${otherId}`,
    `/api/products/${otherId}/status`,
  ])('allows only current MANAGER for write %s', async (path) => {
    const call = () =>
      path === '/api/products'
        ? request(app.getHttpServer()).post(path)
        : request(app.getHttpServer()).patch(path);
    await call()
      .set('Authorization', `Bearer ${token()}`)
      .expect(path === '/api/products' ? 201 : 200);
    http.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ data: { ...activeUser, role: 'STAFF' } }),
        ),
    );
    await expectError(
      call().set('Authorization', `Bearer ${token({ role: 'MANAGER' })}`),
      403,
      'FORBIDDEN',
    );
  });
  it('does not give MANAGER implicit STAFF rights', async () => {
    await expectError(
      request(app.getHttpServer())
        .get('/__test/staff')
        .set('Authorization', `Bearer ${token()}`),
      403,
      'FORBIDDEN',
    );
  });
  it('fails closed when role guard has no authenticated identity', async () => {
    await expectError(
      request(app.getHttpServer()).get('/__test/missing-role'),
      401,
      'UNAUTHORIZED',
    );
  });
  it('rechecks role/status on every request and rejects a newly locked account', async () => {
    await get().expect(200);
    http.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ data: { ...activeUser, status: 'LOCKED' } }),
        ),
    );
    await expectError(get(), 403, 'ACCOUNT_LOCKED');
    expect(http).toHaveBeenCalledTimes(2);
  });
  it('rejects a missing user', async () => {
    http.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
            details: null,
          },
        }),
        { status: 404 },
      ),
    );
    await expectError(get(), 401, 'UNAUTHORIZED');
  });
  it.each([401, 403, 500, 503])(
    'maps upstream %s to redacted DEPENDENCY_UNAVAILABLE',
    async (status) => {
      http.mockResolvedValue(
        new Response('sensitive upstream body', { status }),
      );
      await expectError(get(), 503, 'DEPENDENCY_UNAVAILABLE');
    },
  );
  it('maps network failure to DEPENDENCY_UNAVAILABLE', async () => {
    http.mockRejectedValue(new Error('sensitive network details'));
    await expectError(get(), 503, 'DEPENDENCY_UNAVAILABLE');
  });
  it('maps malformed/mismatched upstream records to DEPENDENCY_UNAVAILABLE', async () => {
    http.mockResolvedValue(
      new Response(JSON.stringify({ data: { ...activeUser, id: otherId } })),
    );
    await expectError(get(), 503, 'DEPENDENCY_UNAVAILABLE');
  });
  it('aborts User HTTP on timeout and denies access', async () => {
    http.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init!.signal!.addEventListener(
            'abort',
            () => reject(new Error('timeout')),
            { once: true },
          ),
        ),
    );
    await expectError(get(), 503, 'DEPENDENCY_UNAVAILABLE');
    expect(http.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
  it('accepts only authenticated order internally without calling User', async () => {
    const result = await request(app.getHttpServer())
      .get(`/internal/products/${otherId}`)
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(200);
    expect(result.body).toEqual({ data: { serviceName: 'order' } });
    expect(http).not.toHaveBeenCalled();
  });
  it.each([
    [{}, 401, 'UNAUTHORIZED'],
    [{ 'X-Service-Name': 'order' }, 401, 'UNAUTHORIZED'],
    [{ 'X-Service-Token': orderToken }, 401, 'UNAUTHORIZED'],
    [
      { 'X-Service-Name': 'order', 'X-Service-Token': 'wrong' },
      401,
      'UNAUTHORIZED',
    ],
    [
      { 'X-Service-Name': 'order', 'X-Service-Token': orderToken + 'extra' },
      401,
      'UNAUTHORIZED',
    ],
    [
      { 'X-Service-Name': 'billing', 'X-Service-Token': orderToken },
      403,
      'FORBIDDEN',
    ],
    [
      { 'X-Service-Name': 'ORDER', 'X-Service-Token': orderToken },
      403,
      'FORBIDDEN',
    ],
    [{ Authorization: `Bearer ${token()}` }, 401, 'UNAUTHORIZED'],
  ] as const)(
    'rejects invalid internal authentication case %#',
    async (headers, status, code) => {
      await expectError(
        request(app.getHttpServer())
          .get(`/internal/products/${otherId}`)
          .set(headers),
        status,
        code,
      );
      expect(http).not.toHaveBeenCalled();
    },
  );
  it('rejects duplicate internal token headers', async () => {
    await expectError(
      request(app.getHttpServer())
        .get(`/internal/products/${otherId}`)
        .set('X-Service-Name', 'order')
        .set('X-Service-Token', [orderToken, orderToken] as unknown as string),
      401,
      'UNAUTHORIZED',
    );
  });
});
