import { Product } from '../../domain/entities/product';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import { authorizeProductAccess } from '../authorization/authorize-product-access';
import type { CreateProductInput } from '../dto/product-input';
import type { ProductOutput } from '../dto/product-output';
import { toProductOutput } from '../mappers/product-output.mapper';
import type { IProductIdGenerator } from '../ports/product-id-generator.interface';
import type { IUserAuthGateway } from '../ports/user-auth.gateway.interface';

export class CreateProductUseCase {
  constructor(
    private readonly products: IProductRepository,
    private readonly users: IUserAuthGateway,
    private readonly ids: IProductIdGenerator,
  ) {}

  async execute(input: CreateProductInput): Promise<ProductOutput> {
    await authorizeProductAccess(this.users, input.actor, ['MANAGER']);
    const product = Product.create({
      id: this.ids.generate(),
      name: input.name,
      sellingPrice: input.sellingPrice,
      category: input.category,
      description: input.description,
      imageUrl: input.imageUrl,
    });
    await this.products.save(product);
    return toProductOutput(product);
  }
}
