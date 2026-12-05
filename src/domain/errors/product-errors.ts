export type ProductField =
  | 'id'
  | 'name'
  | 'description'
  | 'sellingPrice'
  | 'category'
  | 'imageUrl'
  | 'status'
  | 'createdAt'
  | 'updatedAt';

export class ProductValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';

  constructor(
    readonly field: ProductField,
    message: string,
  ) {
    super(message);
    this.name = 'ProductValidationError';
  }
}

export class ProductNotFoundError extends Error {
  readonly code = 'PRODUCT_NOT_FOUND';

  constructor(readonly productId: string) {
    super('Product was not found');
    this.name = 'ProductNotFoundError';
  }
}
