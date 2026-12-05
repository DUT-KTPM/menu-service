import {
  CreateProductInput,
  Product,
  ProductInfo,
  ProductProperties,
} from '../../src/domain/entities/product';
import { ProductCategory } from '../../src/domain/enums/product-category';
import { ProductStatus } from '../../src/domain/enums/product-status';
import {
  ProductNotFoundError,
  ProductValidationError,
} from '../../src/domain/errors/product-errors';

const createdAt = new Date('2026-11-28T01:00:00.000Z');
const changedAt = new Date('2026-11-29T02:00:00.000Z');
const input: CreateProductInput = {
  id: '7b929226-a81d-461b-bdaa-0648d07adf6f',
  name: 'Cà phê sữa',
  sellingPrice: 30000,
  category: ProductCategory.DRINK,
};

function snapshot(product: Product): ProductProperties {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    sellingPrice: product.sellingPrice,
    category: product.category,
    imageUrl: product.imageUrl,
    status: product.status,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

describe('Product domain', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(createdAt);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates an AVAILABLE product with null optional information', () => {
    const product = Product.create(input);
    expect(snapshot(product)).toEqual({
      ...input,
      description: null,
      imageUrl: null,
      status: ProductStatus.AVAILABLE,
      createdAt,
      updatedAt: createdAt,
    });
    expect(product.isAvailable()).toBe(true);
  });

  it.each([ProductCategory.DRINK, ProductCategory.CAKE, ProductCategory.SNACK])(
    'accepts the fixed category %s',
    (category) => {
      expect(Product.create({ ...input, category }).category).toBe(category);
    },
  );

  it('preserves supplied information without normalizing its text', () => {
    const product = Product.create({
      ...input,
      name: ' Cà Phê Sữa ',
      description: '',
      imageUrl: 'https://example.invalid/product.png',
    });
    expect(product.name).toBe(' Cà Phê Sữa ');
    expect(product.description).toBe('');
    expect(product.imageUrl).toBe('https://example.invalid/product.png');
  });

  it.each(['A', 'à'.repeat(150), '🍰'.repeat(150)])(
    'accepts a name at the Unicode length boundaries',
    (name) => {
      expect(Product.create({ ...input, name }).name).toBe(name);
    },
  );

  it.each(['', 'a'.repeat(151), '🍰'.repeat(151), null, undefined, 123])(
    'rejects an invalid name on creation, rehydration and update (%#)',
    (value) => {
      const name = value as unknown as string;
      const product = Product.create(input);
      const original = snapshot(product);
      const error = expect.objectContaining({
        code: 'VALIDATION_ERROR',
        field: 'name',
      });
      expect(() => Product.create({ ...input, name })).toThrow(error);
      expect(() => Product.rehydrate({ ...original, name })).toThrow(error);
      // Undefined means omitted for partial updates.
      if (value !== undefined) {
        expect(() => product.updateInfo({ name })).toThrow(error);
        expect(snapshot(product)).toEqual(original);
      }
    },
  );

  it.each([1, Number.MAX_SAFE_INTEGER])(
    'accepts price boundary %s on creation, rehydration and change',
    (sellingPrice) => {
      const product = Product.create({ ...input, sellingPrice });
      expect(product.sellingPrice).toBe(sellingPrice);
      expect(Product.rehydrate(snapshot(product)).sellingPrice).toBe(
        sellingPrice,
      );
      const another = Product.create(input);
      another.changePrice(sellingPrice);
      expect(another.sellingPrice).toBe(sellingPrice);
    },
  );

  it.each([
    0,
    -1,
    0.5,
    30000.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    '30000',
    null,
    undefined,
  ])('rejects an invalid price without mutation (%#)', (value) => {
    const sellingPrice = value as unknown as number;
    const product = Product.create(input);
    const original = snapshot(product);
    const error = expect.objectContaining({
      code: 'VALIDATION_ERROR',
      field: 'sellingPrice',
    });
    expect(() => Product.create({ ...input, sellingPrice })).toThrow(error);
    expect(() => Product.rehydrate({ ...original, sellingPrice })).toThrow(
      error,
    );
    jest.setSystemTime(changedAt);
    expect(() => product.changePrice(sellingPrice)).toThrow(error);
    expect(snapshot(product)).toEqual(original);
  });

  it.each(['OTHER', 'drink', '', null, undefined])(
    'rejects an invalid category on creation/rehydration (%#)',
    (value) => {
      const category = value as unknown as ProductCategory;
      const original = snapshot(Product.create(input));
      const error = expect.objectContaining({ field: 'category' });
      expect(() => Product.create({ ...input, category })).toThrow(error);
      expect(() => Product.rehydrate({ ...original, category })).toThrow(error);
    },
  );

  it.each(['OTHER', 'available', '', null, undefined])(
    'rejects invalid stored status (%#)',
    (value) => {
      expect(() =>
        Product.rehydrate({
          ...snapshot(Product.create(input)),
          status: value as unknown as ProductStatus,
        }),
      ).toThrow(expect.objectContaining({ field: 'status' }));
    },
  );

  it.each(['', null, undefined, 123])(
    'rejects an invalid identity (%#)',
    (id) => {
      expect(() =>
        Product.create({ ...input, id: id as unknown as string }),
      ).toThrow(expect.objectContaining({ field: 'id' }));
    },
  );

  it.each(['description', 'imageUrl'] as const)(
    'rejects non-string non-null %s',
    (field) => {
      const invalid = { [field]: 123 };
      expect(() => Product.create({ ...input, ...invalid })).toThrow(
        expect.objectContaining({ field }),
      );
      expect(() =>
        Product.rehydrate({ ...snapshot(Product.create(input)), ...invalid }),
      ).toThrow(expect.objectContaining({ field }));
    },
  );

  it('rehydrates an unavailable product without replaying creation', () => {
    const stored = {
      ...snapshot(Product.create(input)),
      status: ProductStatus.UNAVAILABLE,
      updatedAt: changedAt,
      description: 'Đậm vị',
      imageUrl: 'https://example.invalid/image.png',
    };
    jest.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    const product = Product.rehydrate(stored);
    expect(snapshot(product)).toEqual(stored);
    expect(product.isAvailable()).toBe(false);
  });

  it.each(['createdAt', 'updatedAt'] as const)(
    'rejects an invalid stored %s',
    (field) => {
      for (const value of [new Date(Number.NaN), '2026-11-29', null]) {
        expect(() =>
          Product.rehydrate({
            ...snapshot(Product.create(input)),
            [field]: value as Date,
          }),
        ).toThrow(expect.objectContaining({ field }));
      }
    },
  );

  it('rejects an invalid creation timestamp', () => {
    expect(() => Product.create(input, new Date(Number.NaN))).toThrow(
      ProductValidationError,
    );
  });

  it('updates information while preserving identity, creation time, price and status', () => {
    const product = Product.create(input);
    product.disableSelling();
    jest.setSystemTime(changedAt);
    product.updateInfo({
      name: 'Bánh ngọt',
      category: ProductCategory.CAKE,
      description: 'Bánh mới',
      imageUrl: 'https://example.invalid/cake.png',
    });
    expect(snapshot(product)).toEqual({
      ...input,
      name: 'Bánh ngọt',
      category: ProductCategory.CAKE,
      description: 'Bánh mới',
      imageUrl: 'https://example.invalid/cake.png',
      status: ProductStatus.UNAVAILABLE,
      createdAt,
      updatedAt: changedAt,
    });
  });

  it('supports partial updates, omission and explicit null clearing', () => {
    const product = Product.create({
      ...input,
      description: 'Đậm vị',
      imageUrl: 'https://example.invalid/image.png',
    });
    product.updateInfo({ name: 'Cà phê đen', description: undefined });
    expect(product.description).toBe('Đậm vị');
    expect(product.category).toBe(ProductCategory.DRINK);
    expect(product.imageUrl).toBe('https://example.invalid/image.png');
    product.updateInfo({ description: null, imageUrl: null });
    expect(product.name).toBe('Cà phê đen');
    expect(product.description).toBeNull();
    expect(product.imageUrl).toBeNull();
  });

  it.each([
    { name: '' },
    { name: null },
    { category: 'OTHER' },
    { category: null },
    { description: 123 },
    { imageUrl: 123 },
  ])(
    'leaves every field unchanged after an invalid information update (%#)',
    (invalid) => {
      const product = Product.create(input);
      const original = snapshot(product);
      jest.setSystemTime(changedAt);
      expect(() =>
        product.updateInfo({
          name: 'Tên mới',
          description: 'Mô tả mới',
          category: ProductCategory.CAKE,
          imageUrl: 'https://example.invalid/new.png',
          ...invalid,
        } as Partial<ProductInfo>),
      ).toThrow(ProductValidationError);
      expect(snapshot(product)).toEqual(original);
    },
  );

  it('changes only current price and update time, keeping previously copied values', () => {
    const product = Product.create(input);
    const previous = snapshot(product);
    jest.setSystemTime(changedAt);
    product.changePrice(35000);
    expect(snapshot(product)).toEqual({
      ...previous,
      sellingPrice: 35000,
      updatedAt: changedAt,
    });
    expect(previous.sellingPrice).toBe(30000);
  });

  it('disables and enables selling without changing information or price', () => {
    const product = Product.create(input);
    const original = snapshot(product);
    jest.setSystemTime(changedAt);
    product.disableSelling();
    expect(product.isAvailable()).toBe(false);
    expect(snapshot(product)).toEqual({
      ...original,
      status: ProductStatus.UNAVAILABLE,
      updatedAt: changedAt,
    });
    const enabledAt = new Date('2026-11-30T01:00:00Z');
    jest.setSystemTime(enabledAt);
    product.enableSelling();
    expect(product.isAvailable()).toBe(true);
    expect(snapshot(product)).toEqual({ ...original, updatedAt: enabledAt });
  });

  it('treats repeated status, identical information/price and omitted updates as no-ops', () => {
    const product = Product.create(input);
    const original = snapshot(product);
    jest.setSystemTime(changedAt);
    product.enableSelling();
    product.changePrice(input.sellingPrice);
    product.updateInfo({ name: input.name, category: input.category });
    product.updateInfo({});
    product.updateInfo({ name: undefined, category: undefined });
    expect(snapshot(product)).toEqual(original);
    product.disableSelling();
    jest.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    product.disableSelling();
    expect(product.updatedAt).toEqual(changedAt);
  });

  it('copies creation input and dates, including returned timestamp values', () => {
    const mutableInput = { ...input };
    const now = new Date(createdAt);
    const product = Product.create(mutableInput, now);
    mutableInput.name = 'Changed outside';
    mutableInput.sellingPrice = 0;
    now.setFullYear(2000);
    product.createdAt.setFullYear(2000);
    product.updatedAt.setFullYear(2000);
    expect(product.name).toBe(input.name);
    expect(product.sellingPrice).toBe(input.sellingPrice);
    expect(product.createdAt).toEqual(createdAt);
    expect(product.updatedAt).toEqual(createdAt);
    expect(Reflect.set(product, 'sellingPrice', 0)).toBe(false);
    expect(Reflect.set(product, 'status', 'OTHER')).toBe(false);
  });

  it('copies stored properties and dates on rehydration', () => {
    const stored = snapshot(Product.create(input));
    const product = Product.rehydrate(stored);
    stored.createdAt.setFullYear(2000);
    stored.updatedAt.setFullYear(2000);
    Object.assign(stored, { name: '', sellingPrice: 0 });
    expect(product.name).toBe(input.name);
    expect(product.sellingPrice).toBe(input.sellingPrice);
    expect(product.createdAt).toEqual(createdAt);
    expect(product.updatedAt).toEqual(createdAt);
  });

  it('exposes typed business errors with stable codes and no HTTP status', () => {
    const invalid = new ProductValidationError('sellingPrice', 'Invalid price');
    expect(invalid).toBeInstanceOf(Error);
    expect(invalid.name).toBe('ProductValidationError');
    expect(invalid.code).toBe('VALIDATION_ERROR');
    expect(invalid.field).toBe('sellingPrice');
    const missing = new ProductNotFoundError(input.id);
    expect(missing).toBeInstanceOf(Error);
    expect(missing.name).toBe('ProductNotFoundError');
    expect(missing.code).toBe('PRODUCT_NOT_FOUND');
    expect(missing.productId).toBe(input.id);
    expect(missing).not.toHaveProperty('statusCode');
  });
});
