import { Controller, Get, INestApplication, Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, USER_AUTH_GATEWAY } from '../../src/app.module';
import { configureApplication } from '../../src/create-application';
import { Roles } from '../../src/presentation/decorators/roles.decorator';
import { InternalServiceAuth } from '../../src/presentation/decorators/internal-service-auth.decorator';
import { HttpUserAuthGateway } from '../../src/infrastructure/gateways/http-user-auth.gateway';
import { StubUserAuthGateway } from '../../src/infrastructure/gateways/stub-user-auth.gateway';
import {
  activeUser,
  authEnvironmentNames,
  otherId,
  publicPem,
  token,
} from '../support/auth-fixtures';

@Controller('__test')
class StubProbeController {
  @Get('protected')
  @Roles('MANAGER', 'STAFF')
  protected() {
    return { data: 'authorized' };
  }
  @Get('internal')
  @InternalServiceAuth()
  internal() {
    return { data: 'authorized' };
  }
  @Get('undeclared')
  undeclared() {
    return { data: 'must not be reached' };
  }
}

describe('stub selection and fail-closed startup wiring', () => {
  const original = { ...process.env };
  let app: INestApplication | undefined;
  let http: jest.SpiedFunction<typeof fetch>;
  let warning: jest.SpiedFunction<typeof Logger.warn>;
  beforeEach(() => {
    process.env = { ...original, NODE_ENV: 'test', DATABASE_ENABLED: 'false' };
    for (const name of authEnvironmentNames) delete process.env[name];
    http = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('unexpected outbound request'));
    warning = jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    await app?.close();
    app = undefined;
    http.mockRestore();
    warning.mockRestore();
    process.env = original;
  });
  async function start() {
    const module = await Test.createTestingModule({
      imports: [await AppModule.register()],
      controllers: [StubProbeController],
    }).compile();
    app = module.createNestApplication();
    configureApplication(app);
    await app.init();
    return app;
  }
  it('uses HTTP by default and denies verification when dependency configuration is absent', async () => {
    process.env.JWT_PUBLIC_KEY = publicPem;
    const instance = await start();
    expect(instance.get(USER_AUTH_GATEWAY)).toBeInstanceOf(HttpUserAuthGateway);
    const result = await request(instance.getHttpServer())
      .get('/__test/protected')
      .set('Authorization', `Bearer ${token()}`)
      .expect(503);
    expect(result.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(http).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });
  it('warns on explicit stub enablement; JWT remains required and unknown users are denied', async () => {
    Object.assign(process.env, {
      USER_SERVICE_STUB: 'true',
      USER_SERVICE_STUB_USERS: JSON.stringify([activeUser]),
      JWT_PUBLIC_KEY: publicPem,
    });
    const instance = await start();
    expect(instance.get(USER_AUTH_GATEWAY)).toBeInstanceOf(StubUserAuthGateway);
    expect(warning).toHaveBeenCalledWith(
      expect.stringContaining('USER_SERVICE_STUB is enabled'),
      'MenuAuth',
    );
    await request(instance.getHttpServer())
      .get('/__test/protected')
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
    await request(instance.getHttpServer())
      .get('/__test/protected')
      .expect(401);
    await request(instance.getHttpServer())
      .get('/__test/protected')
      .set('Authorization', `Bearer ${token({ sub: otherId })}`)
      .expect(401);
    await request(instance.getHttpServer())
      .get('/__test/undeclared')
      .set('Authorization', `Bearer ${token()}`)
      .expect(403);
    expect(http).not.toHaveBeenCalled();
  });
  it('preserves LOCKED in stub mode', async () => {
    Object.assign(process.env, {
      USER_SERVICE_STUB: 'true',
      USER_SERVICE_STUB_USERS: JSON.stringify([
        { ...activeUser, status: 'LOCKED' },
      ]),
      JWT_PUBLIC_KEY: publicPem,
    });
    const instance = await start();
    const result = await request(instance.getHttpServer())
      .get('/__test/protected')
      .set('Authorization', `Bearer ${token()}`)
      .expect(403);
    expect(result.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(http).not.toHaveBeenCalled();
  });
  it('keeps health/Swagger DB-free while absent verification credentials deny protected routes', async () => {
    const instance = await start();
    const result = await request(instance.getHttpServer())
      .get('/__test/protected')
      .set('Authorization', `Bearer ${token()}`)
      .expect(503);
    expect(result.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    const internal = await request(instance.getHttpServer())
      .get('/__test/internal')
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', 'unconfigured')
      .expect(503);
    expect(internal.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    await request(instance.getHttpServer()).get('/health').expect(200);
    await request(instance.getHttpServer()).get('/docs-json').expect(200);
    expect(http).not.toHaveBeenCalled();
  });
  it('retains auth fields from config validation without reading dotenv', async () => {
    const loader = jest
      .spyOn(ConfigModule, 'forRoot')
      .mockResolvedValue({ module: ConfigModule });
    try {
      await AppModule.register();
      const validate = loader.mock.calls[0][0]!.validate!;
      const result = validate({
        NODE_ENV: 'test',
        DATABASE_ENABLED: 'false',
        JWT_PUBLIC_KEY: publicPem,
        USER_SERVICE_URL: 'http://user-service.invalid:3001',
      });
      expect(result.JWT_PUBLIC_KEY).toBe(publicPem);
      expect(result.USER_SERVICE_URL).toBe('http://user-service.invalid:3001');
      expect(result.DATABASE_ENABLED).toBe(false);
    } finally {
      loader.mockRestore();
    }
  });
  it('rejects startup in production with the stub enabled', async () => {
    process.env.NODE_ENV = 'production';
    process.env.USER_SERVICE_STUB = 'true';
    // Bypass the existing dotenv loader here: the test never reads a local .env.
    const loader = jest
      .spyOn(ConfigModule, 'forRoot')
      .mockResolvedValue({ module: ConfigModule });
    try {
      await expect(AppModule.register()).rejects.toThrow(
        'USER_SERVICE_STUB is forbidden in production',
      );
    } finally {
      loader.mockRestore();
    }
    expect(http).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });
});
