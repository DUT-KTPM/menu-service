import type { ProductCategory } from '../../domain/enums/product-category';
import type { ProductStatus } from '../../domain/enums/product-status';

/** Identity supplied only after the boundary has verified the user's token. */
export interface UserActor {
  readonly userId: string;
}

export interface ProductChanges {
  readonly name?: string;
  readonly description?: string | null;
  readonly sellingPrice?: number;
  readonly category?: ProductCategory;
  readonly imageUrl?: string | null;
}

export interface ListProductsInput {
  readonly actor: UserActor;
  readonly search?: string;
  readonly category?: ProductCategory;
  readonly status?: ProductStatus;
  readonly page?: number;
  readonly limit?: number;
}

export interface GetProductInput {
  readonly actor: UserActor;
  readonly productId: string;
}

export interface CreateProductInput {
  readonly actor: UserActor;
  readonly name: string;
  readonly sellingPrice: number;
  readonly category: ProductCategory;
  readonly description?: string | null;
  readonly imageUrl?: string | null;
}

export interface UpdateProductInput extends GetProductInput {
  readonly changes: ProductChanges;
}

export interface ChangeProductStatusInput extends GetProductInput {
  readonly status: ProductStatus;
}

export interface GetInternalProductInput {
  readonly productId: string;
  /** Verified service identity, never a raw client-supplied header. */
  readonly caller: { readonly serviceName: string };
}
