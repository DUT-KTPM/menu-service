import type { Product } from '../../domain/entities/product';
import type { ProductOutput } from '../dto/product-output';

export function toProductOutput(product: Product): ProductOutput {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    sellingPrice: product.sellingPrice,
    category: product.category,
    imageUrl: product.imageUrl,
    status: product.status,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}
