import { Product } from '../../domain/entities/product';
import { ProductNotFoundError } from '../../domain/errors/product-errors';
import type { IProductRepository } from '../../domain/repositories/product.repository.interface';
import { authorizeProductAccess } from '../authorization/authorize-product-access';
import type { UpdateProductInput } from '../dto/product-input';
import type { ProductOutput } from '../dto/product-output';
import { ApplicationValidationError } from '../errors/application-errors';
import { toProductOutput } from '../mappers/product-output.mapper';
import type { IUserAuthGateway } from '../ports/user-auth.gateway.interface';

const changeFields = [
  'name',
  'description',
  'sellingPrice',
  'category',
  'imageUrl',
];

export class UpdateProductUseCase {
  constructor(
    private readonly products: IProductRepository,
    private readonly users: IUserAuthGateway,
  ) {}

  async execute(input: UpdateProductInput): Promise<ProductOutput> {
    await authorizeProductAccess(this.users, input.actor, ['MANAGER']);
    const changes = input.changes;
    if (
      !changes ||
      typeof changes !== 'object' ||
      Array.isArray(changes) ||
      Object.keys(changes).some((key) => !changeFields.includes(key)) ||
      !Object.values(changes).some((value) => value !== undefined)
    ) {
      throw new ApplicationValidationError(
        'changes',
        'Provide at least one supported product information or price change',
      );
    }
    const current = await this.products.findById(input.productId);
    if (!current) throw new ProductNotFoundError(input.productId);

    // Work on a detached aggregate: invalid multi-field updates or failed saves
    // must not leak partial changes into a repository's loaded instance.
    const product = Product.rehydrate(toProductOutput(current));
    product.updateInfo({
      name: changes.name,
      description: changes.description,
      category: changes.category,
      imageUrl: changes.imageUrl,
    });
    if (changes.sellingPrice !== undefined) {
      product.changePrice(changes.sellingPrice);
    }
    await this.products.save(product);
    return toProductOutput(product);
  }
}
