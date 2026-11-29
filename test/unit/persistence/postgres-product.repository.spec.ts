import { DataSource, Repository, SelectQueryBuilder } from 'typeorm';
import { ProductCategory } from '../../../src/domain/enums/product-category';
import { ProductStatus } from '../../../src/domain/enums/product-status';
import { createDatabaseOptions } from '../../../src/infrastructure/config/database.config';
import { ProductOrmEntity } from '../../../src/infrastructure/persistence/entities/product.orm-entity';
import { ProductMapper } from '../../../src/infrastructure/persistence/mappers/product.mapper';
import { PostgresProductRepository } from '../../../src/infrastructure/persistence/repositories/postgres-product.repository';
import { storedProduct } from './product-fixtures';

// Builds real PostgreSQL metadata/SQL, without initializing a connection or running DDL.
class OfflineDataSource extends DataSource {
  async loadMetadata(): Promise<void> {
    await this.buildMetadatas();
  }
}

describe('PostgresProductRepository (offline)', () => {
  let dataSource: OfflineDataSource;
  let orm: Repository<ProductOrmEntity>;
  let repository: PostgresProductRepository;
  let builder: SelectQueryBuilder<ProductOrmEntity>;

  beforeAll(async () => {
    dataSource = new OfflineDataSource(
      createDatabaseOptions(
        'postgresql://example.invalid/neondb?sslmode=verify-full',
      ),
    );
    jest
      .spyOn(dataSource.driver, 'connect')
      .mockRejectedValue(new Error('DB access forbidden'));
    await dataSource.loadMetadata();
  });
  beforeEach(() => {
    orm = dataSource.getRepository(ProductOrmEntity);
    builder = orm.createQueryBuilder('product');
    jest.spyOn(orm, 'createQueryBuilder').mockReturnValue(builder);
    jest.spyOn(builder, 'getManyAndCount').mockResolvedValue([[], 0]);
    repository = new PostgresProductRepository(orm);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps the approved products schema without generated identities or automatic timestamps', () => {
    const metadata = dataSource.getMetadata(ProductOrmEntity);
    expect(metadata.tableName).toBe('products');
    expect(
      metadata.columns.map((column) => [
        column.databaseName,
        column.type,
        column.length,
        column.isNullable,
      ]),
    ).toEqual([
      ['id', 'uuid', '', false],
      ['name', 'varchar', '150', false],
      ['description', 'text', '', true],
      ['category', 'varchar', '20', false],
      ['selling_price', 'bigint', '', false],
      ['image_url', 'text', '', true],
      ['status', 'varchar', '20', false],
      ['created_at', 'timestamptz', '', false],
      ['updated_at', 'timestamptz', '', false],
    ]);
    expect(
      metadata.primaryColumns.map((column) => column.databaseName),
    ).toEqual(['id']);
    expect(metadata.generatedColumns).toEqual([]);
    expect(metadata.createDateColumn).toBeUndefined();
    expect(metadata.updateDateColumn).toBeUndefined();
    expect(
      metadata.columns.find((column) => column.propertyName === 'status')
        ?.default,
    ).toBe('AVAILABLE');
    expect(
      metadata.indices.map((index) => [
        index.name,
        index.columns.map((column) => column.databaseName),
      ]),
    ).toEqual([['idx_products_category', ['category']]]);
    expect(metadata.checks.map((check) => check.expression).sort()).toEqual([
      "category IN ('DRINK','CAKE','SNACK')",
      'selling_price BETWEEN 1 AND 9007199254740991',
      "status IN ('AVAILABLE','UNAVAILABLE')",
    ]);
    expect(dataSource.isInitialized).toBe(false);
  });

  it('defaults to page 1/20, both statuses, descending creation time and a stable ID tie-breaker', async () => {
    expect(await repository.findAll()).toEqual({ items: [], total: 0 });
    const [sql, parameters] = builder.getQueryAndParameters();
    expect(sql).not.toContain('WHERE');
    expect(sql).toContain(
      'ORDER BY "product"."created_at" DESC, "product"."id" DESC LIMIT 20 OFFSET 0',
    );
    expect(parameters).toEqual([]);
  });

  it('combines literal case-insensitive name search, category/status and pagination with bound parameters', async () => {
    const row = storedProduct();
    jest.mocked(builder.getManyAndCount).mockResolvedValue([[row], 47]);
    const search = "Cà%_\\' OR 1=1 --";
    const result = await repository.findAll({
      search,
      category: ProductCategory.DRINK,
      status: ProductStatus.UNAVAILABLE,
      page: 3,
      limit: 10,
    });
    const [sql, parameters] = builder.getQueryAndParameters();
    expect(sql).toContain(
      'WHERE "product"."name" ILIKE $1 ESCAPE E\'\\\\\' AND "product"."category" = $2 AND "product"."status" = $3',
    );
    expect(sql).toContain('LIMIT 10 OFFSET 20');
    expect(sql).not.toContain(search);
    expect(parameters).toEqual([
      "%Cà\\%\\_\\\\' OR 1=1 --%",
      'DRINK',
      'UNAVAILABLE',
    ]);
    expect(result.total).toBe(47);
    expect(result.items[0].id).toBe(row.id);
    expect(result.items[0].isAvailable()).toBe(false);
  });

  it.each([
    ['%', '%\\%%'],
    ['_', '%\\_%'],
    ['\\', '%\\\\%'],
    ['\\%', '%\\\\\\%%'],
    ['  cà PHÊ  ', '%  cà PHÊ  %'],
    ['', '%%'],
  ])(
    'keeps search %s literal without trimming or changing case',
    async (search, expectedPattern) => {
      await repository.findAll({ search });
      expect(builder.getParameters()).toEqual({
        search: expectedPattern,
      });
      expect(builder.getSql()).toContain('ILIKE');
    },
  );

  it('supports each filter alone without adding an availability restriction', async () => {
    await repository.findAll({ category: ProductCategory.CAKE });
    expect(builder.getParameters()).toEqual({ category: 'CAKE' });
    expect(builder.getSql()).not.toContain('"status" =');
  });

  it('supports status alone and the largest approved page/limit without overflow', async () => {
    await repository.findAll({
      status: ProductStatus.AVAILABLE,
      page: 2147483647,
      limit: 100,
    });
    expect(builder.getParameters()).toEqual({ status: 'AVAILABLE' });
    expect(builder.getSql()).toContain('LIMIT 100 OFFSET 214748364600');
  });

  it.each([
    { page: 0 },
    { page: -1 },
    { page: 1.5 },
    { page: 2147483648 },
    { page: NaN },
    { limit: 0 },
    { limit: -1 },
    { limit: 101 },
    { limit: 2.5 },
    { limit: Infinity },
  ])('rejects invalid pagination %j before query execution', async (query) => {
    await expect(repository.findAll(query)).rejects.toBeInstanceOf(RangeError);
    expect(builder.getManyAndCount).not.toHaveBeenCalled();
  });

  it('returns null only for a missing ID, including unavailable products when present', async () => {
    const row = storedProduct();
    const find = jest
      .spyOn(orm, 'findOneBy')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row);
    expect(await repository.findById(row.id)).toBeNull();
    const found = await repository.findById(row.id);
    expect(found?.id).toBe(row.id);
    expect(found?.status).toBe(ProductStatus.UNAVAILABLE);
    expect(find).toHaveBeenCalledWith({ id: row.id });
  });

  it('saves current Domain values with an exact decimal price and original timestamps', async () => {
    const row = Object.assign(storedProduct(), {
      sellingPrice: '9007199254740991',
    });
    const save = jest.spyOn(orm, 'save').mockResolvedValue(row);
    await expect(
      repository.save(ProductMapper.toDomain(row)),
    ).resolves.toBeUndefined();
    expect(save).toHaveBeenCalledWith(row);
  });

  it('propagates read, query and write failures instead of returning absence or success', async () => {
    const error = new Error('DB unavailable');
    jest.spyOn(orm, 'findOneBy').mockRejectedValue(error);
    jest.mocked(builder.getManyAndCount).mockRejectedValue(error);
    jest.spyOn(orm, 'save').mockRejectedValue(error);
    await expect(repository.findById(storedProduct().id)).rejects.toBe(error);
    await expect(repository.findAll()).rejects.toBe(error);
    await expect(
      repository.save(ProductMapper.toDomain(storedProduct())),
    ).rejects.toBe(error);
  });
});
