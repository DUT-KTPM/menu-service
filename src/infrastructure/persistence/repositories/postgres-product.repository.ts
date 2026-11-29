import type { Repository } from 'typeorm';
import type { Product } from '../../../domain/entities/product';
import type {
  IProductRepository,
  ProductPage,
  ProductQuery,
} from '../../../domain/repositories/product.repository.interface';
import { ProductOrmEntity } from '../entities/product.orm-entity';
import { ProductMapper } from '../mappers/product.mapper';

export class PostgresProductRepository implements IProductRepository {
  constructor(private readonly products: Repository<ProductOrmEntity>) {}

  async findById(id: string): Promise<Product | null> {
    const entity = await this.products.findOneBy({ id });
    return entity === null ? null : ProductMapper.toDomain(entity);
  }

  async findAll(query: ProductQuery = {}): Promise<ProductPage> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    // Prevent TypeORM treating zero/negative pagination as an unbounded query.
    if (!Number.isInteger(page) || page < 1 || page > 2147483647) {
      throw new RangeError('Page must be in 1..2147483647');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Limit must be in 1..100');
    }
    const builder = this.products.createQueryBuilder('product');
    if (query.search !== undefined) {
      // Escape the escape character itself, then LIKE wildcards; bind as data.
      const search = query.search.replace(/[\\%_]/g, '\\$&');
      builder.andWhere("product.name ILIKE :search ESCAPE E'\\\\'", {
        search: `%${search}%`,
      });
    }
    if (query.category !== undefined) {
      builder.andWhere('product.category = :category', {
        category: query.category,
      });
    }
    if (query.status !== undefined) {
      builder.andWhere('product.status = :status', { status: query.status });
    }
    const [entities, total] = await builder
      .orderBy('product.createdAt', 'DESC')
      .addOrderBy('product.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: entities.map((entity) => ProductMapper.toDomain(entity)),
      total,
    };
  }

  async save(product: Product): Promise<void> {
    await this.products.save(ProductMapper.toOrm(product));
  }
}
