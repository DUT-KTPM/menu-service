import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { createApplication } from '../../src/create-application';
import type { IProductRepository } from '../../src/domain/repositories/product.repository.interface';
import { PRODUCT_REPOSITORY } from '../../src/app.module';
import { authEnvironmentNames } from '../support/auth-fixtures';

describe('standalone health scaffold', () => {
  let app: INestApplication;
  const original = { ...process.env };
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_ENABLED = 'false';
    for (const name of authEnvironmentNames) delete process.env[name];
    delete process.env.DATABASE_URL;
    delete process.env.DIRECT_DATABASE_URL;
    app = await createApplication();
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    process.env = original;
  });
  it('answers health without a registered database connection', async () => {
    expect(() => app.get(DataSource)).toThrow();
    const products = app.get<IProductRepository>(PRODUCT_REPOSITORY);
    expect(() => products.findAll()).toThrow('Service Unavailable');
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(response.body).toEqual({
      data: { status: 'ok', service: 'menu-service' },
    });
  });
  it('publishes health and exactly six implemented product operations with contract security/schemas', async () => {
    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    const { paths, components } = response.body;
    expect(Object.keys(paths).sort()).toEqual(
      [
        '/health',
        '/api/products',
        '/api/products/{id}',
        '/api/products/{id}/status',
        '/internal/products/{id}',
      ].sort(),
    );
    expect(paths['/health'].get.responses['200']).toBeDefined();
    expect(paths['/api/products'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(paths['/internal/products/{id}'].get.security).toEqual([
      { serviceName: [], serviceToken: [] },
    ]);
    expect(paths['/internal/products/{id}'].get['x-allowed-callers']).toEqual([
      'order',
    ]);
    for (const [path, method, roles] of [
      ['/api/products', 'get', ['MANAGER', 'STAFF']],
      ['/api/products', 'post', ['MANAGER']],
      ['/api/products/{id}', 'get', ['MANAGER', 'STAFF']],
      ['/api/products/{id}', 'patch', ['MANAGER']],
      ['/api/products/{id}/status', 'patch', ['MANAGER']],
    ] as const) {
      const operation = paths[path][method];
      expect(operation['x-roles']).toEqual(roles);
      expect(Object.keys(operation.responses).sort()).toEqual(
        [
          method === 'post' ? '201' : '200',
          '400',
          '401',
          '403',
          ...(path.includes('{id}') ? ['404'] : []),
          '500',
          '503',
        ].sort(),
      );
      expect(operation.security).toEqual([{ bearerAuth: [] }]);
    }
    const schemas = components.schemas;
    expect(schemas.CreateProductRequestDto).toMatchObject({
      additionalProperties: false,
      required: ['name', 'sellingPrice', 'category'],
      properties: {
        name: { minLength: 1, maxLength: 150 },
        sellingPrice: {
          type: 'integer',
          minimum: 1,
          maximum: Number.MAX_SAFE_INTEGER,
        },
        category: { enum: ['DRINK', 'CAKE', 'SNACK'] },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
      },
    });
    expect(schemas.UpdateProductRequestDto).toMatchObject({
      minProperties: 1,
      additionalProperties: false,
    });
    expect(schemas.UpdateProductRequestDto.required ?? []).toEqual([]);
    expect(
      Object.keys(schemas.UpdateProductRequestDto.properties).sort(),
    ).toEqual(
      ['name', 'description', 'sellingPrice', 'category', 'imageUrl'].sort(),
    );
    expect(schemas.ChangeProductStatusRequestDto).toMatchObject({
      additionalProperties: false,
      required: ['status'],
    });
    expect(paths['/api/products/{id}'].get.parameters).toContainEqual({
      name: 'id',
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    });
    expect(paths['/api/products'].get.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'page',
          schema: expect.objectContaining({
            type: 'integer',
            default: 1,
            maximum: 2147483647,
          }),
        }),
        expect.objectContaining({
          name: 'limit',
          schema: expect.objectContaining({
            type: 'integer',
            default: 20,
            maximum: 100,
          }),
        }),
      ]),
    );
    expect(Object.keys(schemas.InternalProductDto.properties).sort()).toEqual([
      'id',
      'name',
      'sellingPrice',
      'status',
    ]);
    expect(schemas.ProductPageMetaDto).toMatchObject({
      required: ['page', 'limit', 'total'],
      additionalProperties: false,
    });
    expect(schemas.ErrorDto.properties.details).toMatchObject({
      nullable: true,
      additionalProperties: true,
    });
  });
  it('returns a normalized 404 for unimplemented business routes', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/not-implemented')
      .expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.details).toBeNull();
  });
});
