import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule, PRODUCT_REPOSITORY } from '../../src/app.module';
import { configureApplication } from '../../src/create-application';
import type { UserAuthStatus } from '../../src/application/ports/user-auth.gateway.interface';
import { InMemoryProductRepository } from '../unit/application/fakes';
import {
  activeUser,
  authEnvironmentNames,
  orderToken,
  otherId,
  publicPem,
} from './auth-fixtures';

export const staffUser: UserAuthStatus = {
  id: otherId,
  role: 'STAFF',
  status: 'ACTIVE',
};
export const lockedId = '19bba3fc-b974-42a8-b83e-c0fcff7fc73c';

/** Real composition root/guards/use cases, isolated repository and explicit User stub. */
export async function createMenuTestApplication(
  products: InMemoryProductRepository | null = new InMemoryProductRepository(),
): Promise<INestApplication> {
  const original = process.env;
  process.env = { ...original, NODE_ENV: 'test', DATABASE_ENABLED: 'false' };
  for (const name of authEnvironmentNames) delete process.env[name];
  Object.assign(process.env, {
    USER_SERVICE_STUB: 'true',
    USER_SERVICE_STUB_USERS: JSON.stringify([
      activeUser,
      staffUser,
      { ...activeUser, id: lockedId, status: 'LOCKED' },
    ]),
    JWT_PUBLIC_KEY: publicPem,
    INTERNAL_ORDER_SERVICE_TOKEN: orderToken,
  });
  let app: INestApplication | undefined;
  try {
    const builder = Test.createTestingModule({
      imports: [await AppModule.register()],
    });
    if (products)
      builder.overrideProvider(PRODUCT_REPOSITORY).useValue(products);
    const module = await builder.compile();
    app = module.createNestApplication();
    configureApplication(app);
    await app.init();
    return app;
  } catch (error) {
    await app?.close();
    throw error;
  } finally {
    process.env = original;
  }
}
