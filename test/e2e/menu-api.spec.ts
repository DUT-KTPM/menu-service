import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { USER_AUTH_GATEWAY } from '../../src/app.module';
import { StubUserAuthGateway } from '../../src/infrastructure/gateways/stub-user-auth.gateway';
import {
  createMenuTestApplication,
  staffUser,
} from '../support/menu-test-application';
import { orderToken, token } from '../support/auth-fixtures';

describe('Menu API DB-free end-to-end workflow (FR-M01–M05 / UC-M01–M04)', () => {
  let app: INestApplication;
  let http: jest.SpiedFunction<typeof fetch>;
  let warning: jest.SpiedFunction<typeof Logger.warn>;
  beforeAll(async () => {
    http = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Outbound HTTP is forbidden'));
    warning = jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
    app = await createMenuTestApplication();
  });
  afterAll(async () => {
    await app?.close();
    http.mockRestore();
    warning.mockRestore();
  });

  it('creates, reads, searches, updates, disables and internally reads the current product', async () => {
    expect(() => app.get(DataSource)).toThrow();
    expect(app.get(USER_AUTH_GATEWAY)).toBeInstanceOf(StubUserAuthGateway);
    const manager = `Bearer ${token()}`;
    const staff = `Bearer ${token({ sub: staffUser.id })}`;
    const created = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', manager)
      .send({ name: 'Cà phê sữa', sellingPrice: 30000, category: 'DRINK' })
      .expect(201);
    const product = created.body.data;
    expect(Object.keys(created.body)).toEqual(['data']);
    expect(product).toEqual({
      id: expect.any(String),
      name: 'Cà phê sữa',
      sellingPrice: 30000,
      category: 'DRINK',
      status: 'AVAILABLE',
      description: null,
      imageUrl: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(new Date(product.createdAt).toISOString()).toBe(product.createdAt);

    const detail = await request(app.getHttpServer())
      .get(`/api/products/${product.id}`)
      .set('Authorization', staff)
      .expect(200);
    expect(detail.body).toEqual(created.body);
    const list = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', staff)
      .expect(200);
    expect(list.body).toEqual({
      data: [product],
      meta: { page: 1, limit: 20, total: 1 },
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/products/${product.id}`)
      .set('Authorization', manager)
      .send({
        sellingPrice: 35000,
        description: 'Sữa đá',
        imageUrl: 'local-reference',
        category: 'SNACK',
      })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      id: product.id,
      sellingPrice: 35000,
      description: 'Sữa đá',
      category: 'SNACK',
    });
    await request(app.getHttpServer())
      .patch(`/api/products/${product.id}`)
      .set('Authorization', manager)
      .send({ description: null, imageUrl: null })
      .expect(200);
    const disabled = await request(app.getHttpServer())
      .patch(`/api/products/${product.id}/status`)
      .set('Authorization', manager)
      .send({ status: 'UNAVAILABLE' })
      .expect(200);
    expect(disabled.body.data).toMatchObject({
      id: product.id,
      status: 'UNAVAILABLE',
      description: null,
      imageUrl: null,
    });

    const filtered = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', staff)
      .query({
        search: 'PHÊ',
        category: 'SNACK',
        status: 'UNAVAILABLE',
        page: 1,
        limit: 100,
      })
      .expect(200);
    expect(filtered.body).toEqual({
      data: [disabled.body.data],
      meta: { page: 1, limit: 100, total: 1 },
    });
    const emptyPage = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', manager)
      .query({ page: 2, limit: 1 })
      .expect(200);
    expect(emptyPage.body).toEqual({
      data: [],
      meta: { page: 2, limit: 1, total: 1 },
    });

    const internal = await request(app.getHttpServer())
      .get(`/internal/products/${product.id}`)
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', orderToken)
      .expect(200);
    expect(internal.body).toEqual({
      data: {
        id: product.id,
        name: product.name,
        sellingPrice: 35000,
        status: 'UNAVAILABLE',
      },
    });
    const enabled = await request(app.getHttpServer())
      .patch(`/api/products/${product.id}/status`)
      .set('Authorization', manager)
      .send({ status: 'AVAILABLE' })
      .expect(200);
    expect(enabled.body.data.status).toBe('AVAILABLE');
    expect(http).not.toHaveBeenCalled();
  });
});
