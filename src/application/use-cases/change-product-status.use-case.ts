import { Product } from '../../domain/entities/product';
import { ProductStatus } from '../../domain/enums/product-status';
import {
  ProductNotFoundError,
  ProductValidationError,
} from '../../domain/errors/product-errors';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import { authorizeProductAccess } from '../authorization/authorize-product-access';
import type { ChangeProductStatusInput } from '../dto/product-input';
import type { ProductOutput } from '../dto/product-output';
import { toProductOutput } from '../mappers/product-output.mapper';
import type { IUserAuthGateway } from '../ports/user-auth.gateway.interface';

export class ChangeProductStatusUseCase {
  constructor(
    private readonly products: IProductRepository,
    private readonly users: IUserAuthGateway,
  ) {}

  async execute(input: ChangeProductStatusInput): Promise<ProductOutput> {
    await authorizeProductAccess(this.users, input.actor, ['MANAGER']);
    if (!Object.values(ProductStatus).includes(input.status)) {
      throw new ProductValidationError('status', 'Invalid product status');
    }
    const current = await this.products.findById(input.productId);
    if (!current) throw new ProductNotFoundError(input.productId);
    const product = Product.rehydrate(toProductOutput(current));
    if (input.status === ProductStatus.AVAILABLE) {
      product.enableSelling();
    } else {
      product.disableSelling();
    }
    await this.products.save(product);
    return toProductOutput(product);
  }
}
