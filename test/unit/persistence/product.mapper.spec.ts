import { ProductCategory } from '../../../src/domain/enums/product-category';
import { ProductStatus } from '../../../src/domain/enums/product-status';
import { ProductMapper } from '../../../src/infrastructure/persistence/mappers/product.mapper';
import { storedProduct } from './product-fixtures';

describe('ProductMapper', () => {
  it('rehydrates unavailable products without replaying creation or changing timestamps', () => {
    const row = storedProduct();
    const product = ProductMapper.toDomain(row);
    expect(product.id).toBe(row.id);
    expect(product.name).toBe(row.name);
    expect(product.status).toBe(ProductStatus.UNAVAILABLE);
    expect(product.sellingPrice).toBe(35000);
    expect(product.createdAt).toEqual(row.createdAt);
    expect(product.updatedAt).toEqual(row.updatedAt);
    expect(product.description).toBeNull();
    expect(product.imageUrl).toBeNull();
    expect(ProductMapper.toOrm(product)).toEqual(row);
  });

  it.each(['1', '9007199254740990', '9007199254740991'])(
    'converts exact VND integer %s and writes it back as a string',
    (sellingPrice) => {
      const row = Object.assign(storedProduct(), { sellingPrice });
      const product = ProductMapper.toDomain(row);
      expect(BigInt(product.sellingPrice)).toBe(BigInt(sellingPrice));
      expect(Number.isSafeInteger(product.sellingPrice)).toBe(true);
      expect(ProductMapper.toOrm(product).sellingPrice).toBe(sellingPrice);
    },
  );

  it.each([
    '0',
    '-1',
    '9007199254740992',
    '9007199254740993',
    '9223372036854775807',
    '1.5',
    '1e3',
    'NaN',
    'Infinity',
    '',
    ' 1',
    '1 ',
    35000,
    null,
    undefined,
  ])(
    'rejects malformed or unsafe stored price %s without exposing it',
    (sellingPrice) => {
      const row = Object.assign(storedProduct(), { sellingPrice });
      expect(() => ProductMapper.toDomain(row)).toThrow(
        'Stored product selling price',
      );
    },
  );

  it.each(Object.values(ProductCategory))(
    'round-trips category %s and optional text',
    (category) => {
      const row = Object.assign(storedProduct(), {
        category,
        status: ProductStatus.AVAILABLE,
        description: 'Mô tả sản phẩm',
        imageUrl: 'https://example.invalid/product.png',
      });
      expect(ProductMapper.toOrm(ProductMapper.toDomain(row))).toEqual(row);
    },
  );

  it('does not alias stored dates in either mapping direction', () => {
    const row = storedProduct();
    const product = ProductMapper.toDomain(row);
    const mapped = ProductMapper.toOrm(product);
    row.createdAt.setTime(0);
    row.updatedAt.setTime(0);
    mapped.createdAt.setTime(0);
    mapped.updatedAt.setTime(0);
    expect(product.createdAt.toISOString()).toBe('2026-11-28T01:00:00.000Z');
    expect(product.updatedAt.toISOString()).toBe('2026-11-29T01:00:00.000Z');
  });

  it('runs Domain validation for invalid stored category/status/name', () => {
    for (const invalid of [
      { category: 'OTHER' },
      { status: 'OTHER' },
      { name: '' },
    ]) {
      const row = Object.assign(storedProduct(), invalid);
      expect(() => ProductMapper.toDomain(row)).toThrow();
    }
  });
});
