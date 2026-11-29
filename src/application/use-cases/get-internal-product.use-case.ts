import { ProductNotFoundError } from '../../domain/errors/product-errors';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import type { GetInternalProductInput } from '../dto/product-input';
import type { InternalProductOutput } from '../dto/product-output';
import {
  ForbiddenError,
  UnauthorizedError,
} from '../errors/application-errors';

export class GetInternalProductUseCase {
  constructor(private readonly products: IProductRepository) {}

  async execute(
    input: GetInternalProductInput,
  ): Promise<InternalProductOutput> {
    if (!input.caller || !input.caller.serviceName)
      throw new UnauthorizedError();
    if (input.caller.serviceName !== 'order') throw new ForbiddenError();
    const product = await this.products.findById(input.productId);
    if (!product) throw new ProductNotFoundError(input.productId);
    return {
      id: product.id,
      name: product.name,
      sellingPrice: product.sellingPrice,
      status: product.status,
    };
  }
}
