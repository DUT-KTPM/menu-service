import {
  Product,
  ProductProperties,
} from '../../../src/domain/entities/product';
import type {
  IProductRepository,
  ProductPage,
  ProductQuery,
} from '../../../src/domain/repositories/product.repository.interface';
import type {
  IUserAuthGateway,
  UserAuthStatus,
} from '../../../src/application/ports/user-auth.gateway.interface';
import type { IProductIdGenerator } from '../../../src/application/ports/product-id-generator.interface';

export const productId = '7b929226-a81d-461b-bdaa-0648d07adf6f';
export const manager = { userId: '35b80f98-03cb-4d77-b166-c5c4cd4a91bf' };
export const staff = { userId: '5962896a-c52e-4193-8d41-fef371caa5eb' };

export function properties(product: Product): ProductProperties {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    sellingPrice: product.sellingPrice,
    imageUrl: product.imageUrl,
    status: product.status,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

/** Test-only repository. Copy on read/write models explicit persistence. */
export class InMemoryProductRepository implements IProductRepository {
  readonly records = new Map<string, ProductProperties>();

  constructor(products: readonly Product[] = []) {
    for (const product of products)
      this.records.set(product.id, properties(product));
  }

  findById(id: string): Promise<Product | null> {
    const record = this.records.get(id);
    return Promise.resolve(record ? Product.rehydrate(record) : null);
  }

  findAll(query: ProductQuery = {}): Promise<ProductPage> {
    const matches = [...this.records.values()]
      .filter(
        (product) =>
          query.search === undefined ||
          product.name.toLowerCase().includes(query.search.toLowerCase()),
      )
      .filter(
        (product) =>
          query.category === undefined || product.category === query.category,
      )
      .filter(
        (product) =>
          query.status === undefined || product.status === query.status,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return Promise.resolve({
      items: matches
        .slice((page - 1) * limit, page * limit)
        .map(Product.rehydrate),
      total: matches.length,
    });
  }

  save(product: Product): Promise<void> {
    this.records.set(product.id, properties(product));
    return Promise.resolve();
  }
}

export class FakeUserAuthGateway implements IUserAuthGateway {
  readonly accounts = new Map<string, UserAuthStatus>([
    [manager.userId, { id: manager.userId, role: 'MANAGER', status: 'ACTIVE' }],
    [staff.userId, { id: staff.userId, role: 'STAFF', status: 'ACTIVE' }],
  ]);

  getAuthStatus(userId: string): Promise<UserAuthStatus | null> {
    return Promise.resolve(this.accounts.get(userId) ?? null);
  }
}

export class FakeProductIdGenerator implements IProductIdGenerator {
  generate(): string {
    return productId;
  }
}
