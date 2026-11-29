import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { USER_AUTH_GATEWAY } from '../../src/app.module';
import { Product } from '../../src/domain/entities/product';
import { ProductCategory } from '../../src/domain/enums/product-category';
import { StubUserAuthGateway } from '../../src/infrastructure/gateways/stub-user-auth.gateway';
import {
  createMenuTestApplication,
  lockedId,
  staffUser,
} from '../support/menu-test-application';
import { activeUser, orderToken, token } from '../support/auth-fixtures';
import {
  InMemoryProductRepository,
  productId,
} from '../unit/application/fakes';

const missingId = '35b80f98-03cb-4d77-b166-c5c4cd4a91bf';
const valid = { name: 'Trà đào', sellingPrice: 35000, category: 'DRINK' };
const routes = [
  ['get', '/api/products'],
  ['get', `/api/products/${productId}`],
  ['post', '/api/products'],
  ['patch', `/api/products/${productId}`],
  ['patch', `/api/products/${productId}/status`],
] as const;

describe('Menu HTTP validation, authorization and failure integration', () => {
  let app: INestApplication;
  let products: InMemoryProductRepository;
  let outbound: jest.SpiedFunction<typeof fetch>;
  let warning: jest.SpiedFunction<typeof Logger.warn>;
  beforeAll(async () => {
    outbound = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Outbound HTTP is forbidden'));
    warning = jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
    products = new InMemoryProductRepository();
    app = await createMenuTestApplication(products);
  });
  beforeEach(async () => {
    products.records.clear();
    await products.save(
      Product.create({
        id: productId,
        name: valid.name,
        sellingPrice: valid.sellingPrice,
        category: ProductCategory.DRINK,
      }),
    );
  });
  afterEach(() => {
    expect(outbound).not.toHaveBeenCalled();
    jest.restoreAllMocks();
    // Reinstall only this suite's outbound trap after restoring per-test spies.
    outbound = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Outbound HTTP is forbidden'));
  });
  afterAll(async () => {
    await app?.close();
    outbound.mockRestore();
    warning.mockRestore();
  });
  const manager = () => `Bearer ${token()}`;
  const staff = () => `Bearer ${token({ sub: staffUser.id })}`;

  it.each(routes)('%s %s requires a token', async (method, path) => {
    const result = await request(app.getHttpServer())
      [method](path)
      .send(valid)
      .expect(401);
    expect(result.body.error.code).toBe('UNAUTHORIZED');
  });
  it.each(routes)(
    '%s %s rejects a currently LOCKED account',
    async (method, path) => {
      const result = await request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${token({ sub: lockedId })}`)
        .send(valid)
        .expect(403);
      expect(result.body.error.code).toBe('ACCOUNT_LOCKED');
    },
  );
  it.each(routes.slice(2))('STAFF cannot %s %s', async (method, path) => {
    const result = await request(app.getHttpServer())
      [method](path)
      .set('Authorization', staff())
      .send(valid)
      .expect(403);
    expect(result.body.error.code).toBe('FORBIDDEN');
  });
  it.each(['MANAGER', 'STAFF'] as const)(
    '%s can read both public endpoints',
    async (role) => {
      const auth = role === 'MANAGER' ? manager() : staff();
      await request(app.getHttpServer())
        .get('/api/products')
        .set('Authorization', auth)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/products/${productId}`)
        .set('Authorization', auth)
        .expect(200);
    },
  );

  it.each([
    {},
    { ...valid, name: '' },
    { ...valid, name: 'a'.repeat(151) },
    { ...valid, name: 'a\uFE0F'.repeat(76) },
    { ...valid, name: null },
    { ...valid, sellingPrice: 0 },
    { ...valid, sellingPrice: -1 },
    { ...valid, sellingPrice: 1.5 },
    { ...valid, sellingPrice: '35000' },
    { ...valid, sellingPrice: null },
    { ...valid, sellingPrice: 9007199254740992 },
    { ...valid, category: 'OTHER' },
    { ...valid, category: null },
    { ...valid, status: 'UNAVAILABLE' },
    { ...valid, extra: true },
    { ...valid, description: 123 },
    { ...valid, imageUrl: {} },
    [],
  ])('rejects invalid create body %#', async (body) => {
    const save = jest.spyOn(products, 'save');
    const result = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', manager())
      .send(body)
      .expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
    expect(save).not.toHaveBeenCalled();
  });
  it.each([
    {},
    { status: 'UNAVAILABLE' },
    { name: 'valid', extra: 1 },
    { name: null },
    { sellingPrice: null },
    { category: null },
    { name: '' },
    { name: 'a'.repeat(151) },
    { sellingPrice: '1' },
    { sellingPrice: 0 },
    { sellingPrice: 1.1 },
    { sellingPrice: 9007199254740992 },
    { category: 'drink' },
    { description: 1 },
    { imageUrl: [] },
    [],
  ])('rejects invalid information PATCH before saving %#', async (body) => {
    const save = jest.spyOn(products, 'save');
    const result = await request(app.getHttpServer())
      .patch(`/api/products/${productId}`)
      .set('Authorization', manager())
      .send(body)
      .expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
    expect(save).not.toHaveBeenCalled();
  });
  it.each([
    {},
    { status: 'OTHER' },
    { status: null },
    { status: 'UNAVAILABLE', name: 'extra' },
  ])('rejects invalid status PATCH %#', async (body) => {
    const result = await request(app.getHttpServer())
      .patch(`/api/products/${productId}/status`)
      .set('Authorization', manager())
      .send(body)
      .expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
  });
  it.each([
    { page: 0 },
    { page: 2147483648 },
    { page: 1.5 },
    { page: '' },
    { page: 'abc' },
    { page: ['1', '2'] },
    { limit: 0 },
    { limit: 101 },
    { limit: 1.5 },
    { limit: '' },
    { limit: ['1', '2'] },
    { search: ['a', 'b'] },
    { category: 'OTHER' },
    { status: 'OTHER' },
    { extra: 1 },
  ])('rejects invalid list query %#', async (query) => {
    const result = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager())
      .query(query)
      .expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
  });
  it.each([
    ['get', '/api/products/not-a-uuid', undefined],
    ['patch', '/api/products/not-a-uuid', { name: 'Valid' }],
    ['patch', '/api/products/not-a-uuid/status', { status: 'AVAILABLE' }],
  ] as const)('validates path UUID for %s %s', async (method, path, body) => {
    const call = request(app.getHttpServer())
      [method](path)
      .set('Authorization', manager());
    const result = await (body ? call.send(body) : call).expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
  });
  it.each([
    ['get', `/api/products/${missingId}`, undefined],
    ['patch', `/api/products/${missingId}`, { name: 'Valid' }],
    ['patch', `/api/products/${missingId}/status`, { status: 'AVAILABLE' }],
  ] as const)(
    'maps a missing product for %s %s',
    async (method, path, body) => {
      const call = request(app.getHttpServer())
        [method](path)
        .set('Authorization', manager());
      const result = await (body ? call.send(body) : call).expect(404);
      expect(result.body).toEqual({
        error: {
          code: 'PRODUCT_NOT_FOUND',
          message: 'Product was not found',
          details: null,
        },
      });
    },
  );
  it.each([1, Number.MAX_SAFE_INTEGER])(
    'accepts safe integer price boundary %s and 150 Unicode name characters',
    async (sellingPrice) => {
      const result = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', manager())
        .send({ ...valid, name: '🍵'.repeat(150), sellingPrice })
        .expect(201);
      expect(result.body.data.sellingPrice).toBe(sellingPrice);
    },
  );
  it('accepts page/limit maximum and filters with no matches', async () => {
    const result = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager())
      .query({
        page: 2147483647,
        limit: 100,
        search: 'missing',
        category: 'CAKE',
        status: 'UNAVAILABLE',
      })
      .expect(200);
    expect(result.body).toEqual({
      data: [],
      meta: { page: 2147483647, limit: 100, total: 0 },
    });
  });
  it('fails closed when User authorization fails in either guard or use case', async () => {
    const gateway = app.get<StubUserAuthGateway>(USER_AUTH_GATEWAY);
    const status = jest.spyOn(gateway, 'getAuthStatus');
    status.mockRejectedValueOnce(new Error('private-upstream-detail'));
    const first = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager())
      .expect(503);
    expect(first.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    status
      .mockResolvedValueOnce(activeUser)
      .mockRejectedValueOnce(new Error('private-upstream-detail'));
    const second = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager())
      .expect(503);
    expect(second.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(JSON.stringify([first.body, second.body])).not.toContain(
      'private-upstream-detail',
    );
  });
  it('redacts unexpected persistence errors', async () => {
    jest
      .spyOn(products, 'findAll')
      .mockRejectedValueOnce(new Error('private-database-detail'));
    const result = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager())
      .expect(500);
    expect(result.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
        details: null,
      },
    });
  });

  const internal = (id = productId) =>
    request(app.getHttpServer()).get(`/internal/products/${id}`);
  it('requires both internal credentials and allows only order', async () => {
    await internal().expect(401);
    await internal().set('Authorization', manager()).expect(401);
    await internal().set('X-Service-Name', 'order').expect(401);
    await internal().set('X-Service-Token', orderToken).expect(401);
    await internal()
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', 'wrong-test-credential')
      .expect(401);
    const denied = await internal()
      .set('X-Service-Name', 'billing')
      .set('X-Service-Token', orderToken)
      .expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });
  it('validates internal UUID, returns PRODUCT_NOT_FOUND and never calls User', async () => {
    const gateway = jest.spyOn(
      app.get<StubUserAuthGateway>(USER_AUTH_GATEWAY),
      'getAuthStatus',
    );
    const invalid = await internal('bad-id')
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    const missing = await internal(missingId)
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(404);
    expect(missing.body.error.code).toBe('PRODUCT_NOT_FOUND');
    await internal()
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(200);
    expect(gateway).not.toHaveBeenCalled();
  });
});
