import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { ProductCategory } from '../../../domain/enums/product-category';
import { ProductStatus } from '../../../domain/enums/product-status';

@Entity('products')
@Index('idx_products_category', ['category'])
@Check('chk_products_category', "category IN ('DRINK','CAKE','SNACK')")
@Check('chk_products_status', "status IN ('AVAILABLE','UNAVAILABLE')")
@Check(
  'chk_products_selling_price',
  'selling_price BETWEEN 1 AND 9007199254740991',
)
export class ProductOrmEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', length: 20 })
  category!: ProductCategory;

  // PostgreSQL int8 is read/written as a decimal string, never a rounded number.
  @Column({ name: 'selling_price', type: 'bigint' })
  sellingPrice!: string;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl!: string | null;

  @Column({ type: 'varchar', length: 20, default: ProductStatus.AVAILABLE })
  status!: ProductStatus;

  // Domain owns timestamps; ordinary columns preserve them on every save.
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
