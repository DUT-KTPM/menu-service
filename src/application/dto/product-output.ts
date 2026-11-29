import type { ProductCategory } from '../../domain/enums/product-category';
import type { ProductStatus } from '../../domain/enums/product-status';

export interface ProductOutput {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly sellingPrice: number;
  readonly category: ProductCategory;
  readonly imageUrl: string | null;
  readonly status: ProductStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ListProductsOutput {
  readonly items: readonly ProductOutput[];
  readonly page: number;
  readonly limit: number;
  readonly total: number;
}

export interface InternalProductOutput {
  readonly id: string;
  readonly name: string;
  readonly sellingPrice: number;
  readonly status: ProductStatus;
}
