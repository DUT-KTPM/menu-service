import { ProductCategory } from '../../domain/enums/product-category';
import { ProductStatus } from '../../domain/enums/product-status';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import { authorizeProductAccess } from '../authorization/authorize-product-access';
import type { ListProductsInput } from '../dto/product-input';
import type { ListProductsOutput } from '../dto/product-output';
import { ApplicationValidationError } from '../errors/application-errors';
import { toProductOutput } from '../mappers/product-output.mapper';
import type { IUserAuthGateway } from '../ports/user-auth.gateway.interface';

export class ListProductsUseCase {
  constructor(
    private readonly products: IProductRepository,
    private readonly users: IUserAuthGateway,
  ) {}

  async execute(input: ListProductsInput): Promise<ListProductsOutput> {
    await authorizeProductAccess(this.users, input.actor, ['MANAGER', 'STAFF']);
    const page = input.page === undefined ? 1 : input.page;
    const limit = input.limit === undefined ? 20 : input.limit;
    if (!Number.isInteger(page) || page < 1 || page > 2147483647) {
      throw new ApplicationValidationError(
        'page',
        'Page must be in 1..2147483647',
      );
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new ApplicationValidationError('limit', 'Limit must be in 1..100');
    }
    if (input.search !== undefined && typeof input.search !== 'string') {
      throw new ApplicationValidationError('search', 'Search must be a string');
    }
    if (
      input.category !== undefined &&
      !Object.values(ProductCategory).includes(input.category)
    ) {
      throw new ApplicationValidationError(
        'category',
        'Invalid product category',
      );
    }
    if (
      input.status !== undefined &&
      !Object.values(ProductStatus).includes(input.status)
    ) {
      throw new ApplicationValidationError('status', 'Invalid product status');
    }
    const result = await this.products.findAll({
      search: input.search,
      category: input.category,
      status: input.status,
      page,
      limit,
    });
    return {
      items: result.items.map(toProductOutput),
      page,
      limit,
      total: result.total,
    };
  }
}
