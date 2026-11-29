import { Product } from '../../../domain/entities/product';
import { ProductOrmEntity } from '../entities/product.orm-entity';

export class ProductMapper {
  static toDomain(entity: ProductOrmEntity): Product {
    // Check the exact integer before Number conversion, including corrupt rows.
    if (
      typeof entity.sellingPrice !== 'string' ||
      !/^\d+$/.test(entity.sellingPrice)
    ) {
      throw new Error('Stored product selling price must be a decimal integer');
    }
    const price = BigInt(entity.sellingPrice);
    if (price < 1n || price > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(
        'Stored product selling price is outside the safe VND range',
      );
    }
    return Product.rehydrate({
      id: entity.id,
      name: entity.name,
      description: entity.description,
      category: entity.category,
      sellingPrice: Number(price),
      imageUrl: entity.imageUrl,
      status: entity.status,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    });
  }

  static toOrm(product: Product): ProductOrmEntity {
    return Object.assign(new ProductOrmEntity(), {
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
      sellingPrice: String(product.sellingPrice),
      imageUrl: product.imageUrl,
      status: product.status,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    });
  }
}
