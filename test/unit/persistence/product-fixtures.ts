import { ProductCategory } from '../../../src/domain/enums/product-category';
import { ProductStatus } from '../../../src/domain/enums/product-status';
import { ProductOrmEntity } from '../../../src/infrastructure/persistence/entities/product.orm-entity';

export function storedProduct(): ProductOrmEntity {
  return Object.assign(new ProductOrmEntity(), {
    id: 'ca7675d0-926e-49c9-8553-a27e967d2501',
    name: 'Cà phê sữa',
    description: null,
    category: ProductCategory.DRINK,
    sellingPrice: '35000',
    imageUrl: null,
    status: ProductStatus.UNAVAILABLE,
    createdAt: new Date('2026-11-28T01:00:00.000Z'),
    updatedAt: new Date('2026-11-29T01:00:00.000Z'),
  });
}
