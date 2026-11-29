import { ProductNotFoundError } from '../../domain/errors/product-errors';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import { authorizeProductAccess } from '../authorization/authorize-product-access';
import type { GetProductInput } from '../dto/product-input';
import type { ProductOutput } from '../dto/product-output';
import { toProductOutput } from '../mappers/product-output.mapper';
import type { IUserAuthGateway } from '../ports/user-auth.gateway.interface';

export class GetProductUseCase {
  constructor(
    private readonly products: IProductRepository,
    private readonly users: IUserAuthGateway,
  ) {}

  async execute(input: GetProductInput): Promise<ProductOutput> {
    await authorizeProductAccess(this.users, input.actor, ['MANAGER', 'STAFF']);
    const product = await this.products.findById(input.productId);
    if (!product) throw new ProductNotFoundError(input.productId);
    return toProductOutput(product);
  }
}
