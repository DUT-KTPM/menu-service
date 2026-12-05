import { ProductCategory } from '../enums/product-category';
import { ProductStatus } from '../enums/product-status';
import { ProductValidationError } from '../errors/product-errors';

export interface ProductInfo {
  readonly name: string;
  readonly description: string | null;
  readonly category: ProductCategory;
  readonly imageUrl: string | null;
}

export interface CreateProductInput {
  readonly id: string;
  readonly name: string;
  readonly sellingPrice: number;
  readonly category: ProductCategory;
  readonly description?: string | null;
  readonly imageUrl?: string | null;
}

export interface ProductProperties extends ProductInfo {
  readonly id: string;
  readonly sellingPrice: number;
  readonly status: ProductStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Product {
  #properties: ProductProperties;

  private constructor(properties: ProductProperties) {
    Product.validate(properties);
    this.#properties = {
      ...properties,
      createdAt: new Date(properties.createdAt.getTime()),
      updatedAt: new Date(properties.updatedAt.getTime()),
    };
  }

  static create(input: CreateProductInput, now = new Date()): Product {
    return new Product({
      id: input.id,
      name: input.name,
      description: input.description ?? null,
      sellingPrice: input.sellingPrice,
      category: input.category,
      imageUrl: input.imageUrl ?? null,
      status: ProductStatus.AVAILABLE,
      createdAt: now,
      updatedAt: now,
    });
  }

  static rehydrate(properties: ProductProperties): Product {
    return new Product(properties);
  }

  get id(): string {
    return this.#properties.id;
  }

  get name(): string {
    return this.#properties.name;
  }

  get description(): string | null {
    return this.#properties.description;
  }

  get sellingPrice(): number {
    return this.#properties.sellingPrice;
  }

  get category(): ProductCategory {
    return this.#properties.category;
  }

  get imageUrl(): string | null {
    return this.#properties.imageUrl;
  }

  get status(): ProductStatus {
    return this.#properties.status;
  }

  get createdAt(): Date {
    return new Date(this.#properties.createdAt.getTime());
  }

  get updatedAt(): Date {
    return new Date(this.#properties.updatedAt.getTime());
  }

  updateInfo(info: Partial<ProductInfo>): void {
    // Undefined means omitted; null explicitly clears nullable information.
    this.apply({
      ...this.#properties,
      name: info.name === undefined ? this.name : info.name,
      description:
        info.description === undefined ? this.description : info.description,
      category: info.category === undefined ? this.category : info.category,
      imageUrl: info.imageUrl === undefined ? this.imageUrl : info.imageUrl,
    });
  }

  changePrice(sellingPrice: number): void {
    this.apply({ ...this.#properties, sellingPrice });
  }

  enableSelling(): void {
    this.apply({ ...this.#properties, status: ProductStatus.AVAILABLE });
  }

  disableSelling(): void {
    this.apply({ ...this.#properties, status: ProductStatus.UNAVAILABLE });
  }

  isAvailable(): boolean {
    return this.status === ProductStatus.AVAILABLE;
  }

  private apply(next: ProductProperties): void {
    // Validate the entire candidate before changing any part of the aggregate.
    Product.validate(next);
    if (
      next.name === this.name &&
      next.description === this.description &&
      next.sellingPrice === this.sellingPrice &&
      next.category === this.category &&
      next.imageUrl === this.imageUrl &&
      next.status === this.status
    ) {
      return;
    }
    this.#properties = { ...next, updatedAt: new Date() };
  }

  private static validate(properties: ProductProperties): void {
    if (typeof properties.id !== 'string' || properties.id.length === 0) {
      throw new ProductValidationError('id', 'Product id must not be empty');
    }
    // Count Unicode code points, consistent with OpenAPI string length.
    const nameLength =
      typeof properties.name === 'string'
        ? Array.from(properties.name).length
        : 0;
    if (nameLength < 1 || nameLength > 150) {
      throw new ProductValidationError(
        'name',
        'Product name must contain 1 to 150 characters',
      );
    }
    if (
      !Number.isSafeInteger(properties.sellingPrice) ||
      properties.sellingPrice < 1
    ) {
      throw new ProductValidationError(
        'sellingPrice',
        'Selling price must be an integer from 1 to 9007199254740991 VND',
      );
    }
    if (!Object.values(ProductCategory).includes(properties.category)) {
      throw new ProductValidationError(
        'category',
        'Product category is invalid',
      );
    }
    if (!Object.values(ProductStatus).includes(properties.status)) {
      throw new ProductValidationError('status', 'Product status is invalid');
    }
    for (const field of ['description', 'imageUrl'] as const) {
      if (properties[field] !== null && typeof properties[field] !== 'string') {
        throw new ProductValidationError(
          field,
          field + ' must be a string or null',
        );
      }
    }
    for (const field of ['createdAt', 'updatedAt'] as const) {
      const value = properties[field];
      if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
        throw new ProductValidationError(
          field,
          field + ' must be a valid date',
        );
      }
    }
  }
}
