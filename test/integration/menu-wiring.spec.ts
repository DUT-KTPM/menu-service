import { INestApplication, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule, PRODUCT_REPOSITORY } from '../../src/app.module';
import { ProductOrmEntity } from '../../src/infrastructure/persistence/entities/product.orm-entity';
import { PostgresProductRepository } from '../../src/infrastructure/persistence/repositories/postgres-product.repository';
import { createMenuTestApplication } from '../support/menu-test-application';
import {
  authEnvironmentNames,
  orderToken,
  token,
} from '../support/auth-fixtures';

@Module({})
class OfflineDatabaseModule {}

describe('Product composition root without live dependencies', () => {
  let app: INestApplication | undefined;
  const original = process.env;
  afterEach(async () => {
    await app?.close();
    app = undefined;
    process.env = original;
    jest.restoreAllMocks();
  });

  it('boots without DB and reports a normalized 503 only when a protected product API needs persistence', async () => {
    jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
    const outbound = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Outbound HTTP is forbidden'));
    app = await createMenuTestApplication(null);
    expect(() => app!.get(DataSource)).toThrow();
    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get('/docs-json').expect(200);
    await request(app.getHttpServer()).get('/api/products').expect(401);
    const result = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', `Bearer ${token()}`)
      .expect(503);
    expect(result.body).toEqual({
      error: {
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'A required dependency is unavailable',
        details: null,
      },
    });
    await request(app.getHttpServer())
      .get('/internal/products/7b929226-a81d-461b-bdaa-0648d07adf6f')
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(503);
    expect(outbound).not.toHaveBeenCalled();
  });

  it('selects the existing Postgres adapter when enabled, with TypeORM initialization replaced offline', async () => {
    process.env = {
      ...original,
      NODE_ENV: 'test',
      DATABASE_ENABLED: 'true',
      DATABASE_URL: 'postgresql://menu-test.invalid/neondb?sslmode=verify-full',
    };
    for (const name of authEnvironmentNames) delete process.env[name];
    const repository = { findOneBy: jest.fn().mockResolvedValue(null) };
    const dataSource = { getRepository: jest.fn().mockReturnValue(repository) };
    const initialize = jest
      .spyOn(TypeOrmModule, 'forRootAsync')
      .mockReturnValue({
        module: OfflineDatabaseModule,
        providers: [{ provide: DataSource, useValue: dataSource }],
        exports: [DataSource],
      });
    const module = await Test.createTestingModule({
      imports: [await AppModule.register()],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const products = app.get<PostgresProductRepository>(PRODUCT_REPOSITORY);
    expect(products).toBeInstanceOf(PostgresProductRepository);
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(dataSource.getRepository).toHaveBeenCalledWith(ProductOrmEntity);
    await expect(
      products.findById('7b929226-a81d-461b-bdaa-0648d07adf6f'),
    ).resolves.toBeNull();
    expect(repository.findOneBy).toHaveBeenCalledWith({
      id: '7b929226-a81d-461b-bdaa-0648d07adf6f',
    });
  });
});
