import type { Product } from '../entities/product';
import type { ProductCategory } from '../enums/product-category';
import type { ProductStatus } from '../enums/product-status';

export interface ProductQuery {
  /** Case-insensitive literal substring of the product name. */
  readonly search?: string;
  readonly category?: ProductCategory;
  /** Omitted means both AVAILABLE and UNAVAILABLE. */
  readonly status?: ProductStatus;
  /** Defaults to 1; positive integer. */
  readonly page?: number;
  /** Defaults to 20; integer from 1 to 100. */
  readonly limit?: number;
}

export interface ProductPage {
  readonly items: readonly Product[];
  /** Number of matching products before pagination. */
  readonly total: number;
}

export interface IProductRepository {
  /** Returns null only when absent; unavailable products are still returned. */
  findById(id: string): Promise<Product | null>;
  /** Applies combined filters, orders by createdAt DESC, then paginates. */
  findAll(query?: ProductQuery): Promise<ProductPage>;
  save(product: Product): Promise<void>;
}
