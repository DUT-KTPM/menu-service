import { Product } from '../../../src/domain/entities/product';
import { ProductCategory } from '../../../src/domain/enums/product-category';
import { ProductStatus } from '../../../src/domain/enums/product-status';
import {
  ProductNotFoundError,
  ProductValidationError,
} from '../../../src/domain/errors/product-errors';
import type {
  ListProductsInput,
  ProductChanges,
  UserActor,
} from '../../../src/application/dto/product-input';
import type { UserAuthStatus } from '../../../src/application/ports/user-auth.gateway.interface';
import {
  AccountLockedError,
  ApplicationValidationError,
  DependencyUnavailableError,
  ForbiddenError,
  UnauthorizedError,
} from '../../../src/application/errors/application-errors';
import { ChangeProductStatusUseCase } from '../../../src/application/use-cases/change-product-status.use-case';
import { CreateProductUseCase } from '../../../src/application/use-cases/create-product.use-case';
import { GetInternalProductUseCase } from '../../../src/application/use-cases/get-internal-product.use-case';
import { GetProductUseCase } from '../../../src/application/use-cases/get-product.use-case';
import { ListProductsUseCase } from '../../../src/application/use-cases/list-products.use-case';
import { UpdateProductUseCase } from '../../../src/application/use-cases/update-product.use-case';
import {
  FakeProductIdGenerator,
  FakeUserAuthGateway,
  InMemoryProductRepository,
  manager,
  productId,
  properties,
  staff,
} from './fakes';

const createdAt = new Date('2026-11-28T01:00:00.000Z');
const changedAt = new Date('2026-11-29T02:00:00.000Z');
const productInfo = {
  name: 'Cà phê sữa',
  sellingPrice: 30000,
  category: ProductCategory.DRINK,
  description: 'Có sữa',
  imageUrl: 'https://example.invalid/coffee.png',
};

describe('Product application', () => {
  let products: InMemoryProductRepository;
  let users: FakeUserAuthGateway;
  let ids: FakeProductIdGenerator;
  let existing: Product;
  let list: ListProductsUseCase;
  let get: GetProductUseCase;
  let create: CreateProductUseCase;
  let update: UpdateProductUseCase;
  let changeStatus: ChangeProductStatusUseCase;
  let internalGet: GetInternalProductUseCase;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(createdAt);
    existing = Product.create({ id: productId, ...productInfo });
    products = new InMemoryProductRepository([existing]);
    users = new FakeUserAuthGateway();
    ids = new FakeProductIdGenerator();
    list = new ListProductsUseCase(products, users);
    get = new GetProductUseCase(products, users);
    create = new CreateProductUseCase(products, users, ids);
    update = new UpdateProductUseCase(products, users);
    changeStatus = new ChangeProductStatusUseCase(products, users);
    internalGet = new GetInternalProductUseCase(products);
    jest.setSystemTime(changedAt);
  });

  afterEach(() => jest.useRealTimers());

  describe('list and get (UC-M01)', () => {
    it.each([manager, staff])(
      'allows either current ACTIVE role to list and get',
      async (actor) => {
        const result = await list.execute({ actor });
        expect(result).toEqual({
          items: [properties(existing)],
          page: 1,
          limit: 20,
          total: 1,
        });
        expect(await get.execute({ actor, productId })).toEqual(
          properties(existing),
        );
        expect(result.items[0]).not.toBeInstanceOf(Product);
      },
    );

    it('passes combined filters and explicit pagination to the repository', async () => {
      const findAll = jest.spyOn(products, 'findAll');
      const query = {
        search: 'PHÊ',
        category: ProductCategory.DRINK,
        status: ProductStatus.AVAILABLE,
        page: 1,
        limit: 5,
      };
      const result = await list.execute({ actor: staff, ...query });
      expect(findAll).toHaveBeenCalledWith(query);
      expect(result.items.map((item) => item.id)).toEqual([productId]);
      expect(result.total).toBe(1);
    });

    it('includes unavailable products by default and paginates newest first', async () => {
      const newer = Product.create({ ...productInfo, id: 'newer' });
      newer.disableSelling();
      await products.save(newer);
      const first = await list.execute({ actor: manager, limit: 1 });
      expect(first.items[0].id).toBe('newer');
      expect(first.items[0].status).toBe(ProductStatus.UNAVAILABLE);
      expect(first.total).toBe(2);
      const second = await list.execute({ actor: manager, page: 2, limit: 1 });
      expect(second.items[0].id).toBe(productId);
      expect(second.total).toBe(2);
      expect(
        (await list.execute({ actor: staff, status: ProductStatus.AVAILABLE }))
          .items,
      ).toHaveLength(1);
    });

    it('returns empty items with the full matching count on a page beyond the end', async () => {
      expect(await list.execute({ actor: staff, page: 3, limit: 1 })).toEqual({
        items: [],
        page: 3,
        limit: 1,
        total: 1,
      });
      expect(await list.execute({ actor: staff, search: 'no match' })).toEqual({
        items: [],
        page: 1,
        limit: 20,
        total: 0,
      });
    });

    it('keeps search literal, case-insensitive and untrimmed', async () => {
      const findAll = jest.spyOn(products, 'findAll');
      expect((await list.execute({ actor: staff, search: '%' })).items).toEqual(
        [],
      );
      expect(
        (await list.execute({ actor: staff, search: ' CÀ' })).items,
      ).toEqual([]);
      expect(findAll).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: ' CÀ' }),
      );
    });

    it.each([
      { page: 0 },
      { page: -1 },
      { page: 1.5 },
      { page: 2147483648 },
      { page: NaN },
      { limit: 0 },
      { limit: 101 },
      { limit: 1.5 },
      { limit: Infinity },
      { page: null },
      { limit: null },
      { search: 1 },
      { category: 'OTHER' },
      { status: 'OTHER' },
    ])(
      'rejects invalid list parameters %j before repository access',
      async (query) => {
        const findAll = jest.spyOn(products, 'findAll');
        await expect(
          list.execute({ actor: staff, ...query } as ListProductsInput),
        ).rejects.toBeInstanceOf(ApplicationValidationError);
        expect(findAll).not.toHaveBeenCalled();
      },
    );

    it('accepts the maximum contract page and limit', async () => {
      expect(
        await list.execute({ actor: staff, page: 2147483647, limit: 100 }),
      ).toEqual({ items: [], page: 2147483647, limit: 100, total: 1 });
    });

    it('returns an unavailable product by ID and isolates output dates', async () => {
      existing.disableSelling();
      await products.save(existing);
      const output = await get.execute({ actor: staff, productId });
      expect(output.status).toBe(ProductStatus.UNAVAILABLE);
      output.createdAt.setUTCFullYear(2000);
      expect(
        (await get.execute({ actor: staff, productId })).createdAt,
      ).toEqual(createdAt);
    });
  });

  describe('create (UC-M02)', () => {
    it('generates identity, saves AVAILABLE and returns a plain output', async () => {
      products.records.clear();
      const generate = jest.spyOn(ids, 'generate');
      const save = jest.spyOn(products, 'save');
      const output = await create.execute({ actor: manager, ...productInfo });
      expect(generate).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.calls[0][0]).toBeInstanceOf(Product);
      expect(output).toEqual({
        id: productId,
        ...productInfo,
        status: ProductStatus.AVAILABLE,
        createdAt: changedAt,
        updatedAt: changedAt,
      });
      expect(output).not.toBeInstanceOf(Product);
      expect(properties((await products.findById(productId))!)).toEqual(output);
    });

    it('defaults optional description and image to null', async () => {
      const output = await create.execute({
        actor: manager,
        name: 'Bánh',
        sellingPrice: 1,
        category: ProductCategory.CAKE,
      });
      expect(output.description).toBeNull();
      expect(output.imageUrl).toBeNull();
    });

    it.each([0, -1, 1.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
      'rejects invalid price %s without saving',
      async (sellingPrice) => {
        const save = jest.spyOn(products, 'save');
        await expect(
          create.execute({ actor: manager, ...productInfo, sellingPrice }),
        ).rejects.toBeInstanceOf(ProductValidationError);
        expect(save).not.toHaveBeenCalled();
      },
    );

    it('accepts the highest safe VND price', async () => {
      expect(
        (
          await create.execute({
            actor: manager,
            ...productInfo,
            sellingPrice: Number.MAX_SAFE_INTEGER,
          })
        ).sellingPrice,
      ).toBe(Number.MAX_SAFE_INTEGER);
    });

    it.each([
      { name: '' },
      { name: 'a'.repeat(151) },
      { category: 'OTHER' as ProductCategory },
    ])('delegates product validation to Domain', async (invalid) => {
      const save = jest.spyOn(products, 'save');
      await expect(
        create.execute({ actor: manager, ...productInfo, ...invalid }),
      ).rejects.toBeInstanceOf(ProductValidationError);
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('update (UC-M03)', () => {
    it('updates information and price together, retaining identity/status/creation', async () => {
      existing.disableSelling();
      await products.save(existing);
      const changes = {
        name: 'Bánh mới',
        category: ProductCategory.CAKE,
        sellingPrice: 35000,
        description: null,
        imageUrl: null,
      };
      const output = await update.execute({
        actor: manager,
        productId,
        changes,
      });
      expect(output).toEqual({
        ...properties(existing),
        ...changes,
        updatedAt: changedAt,
      });
      expect(output.status).toBe(ProductStatus.UNAVAILABLE);
      expect(properties((await products.findById(productId))!)).toEqual(output);
    });

    it('preserves omitted fields, distinguishes null and accepts price-only updates', async () => {
      const output = await update.execute({
        actor: manager,
        productId,
        changes: { sellingPrice: 35000, description: undefined },
      });
      expect(output).toEqual({
        ...properties(existing),
        sellingPrice: 35000,
        updatedAt: changedAt,
      });
      const cleared = await update.execute({
        actor: manager,
        productId,
        changes: { description: null },
      });
      expect(cleared.description).toBeNull();
      expect(cleared.imageUrl).toBe(productInfo.imageUrl);
    });

    it.each([
      {},
      { name: undefined },
      { status: ProductStatus.UNAVAILABLE },
      { extra: true },
      { name: 'Valid', extra: true },
      null,
      [],
    ])('rejects empty/unknown changes %j', async (changes) => {
      const save = jest.spyOn(products, 'save');
      await expect(
        update.execute({
          actor: manager,
          productId,
          changes: changes as ProductChanges,
        }),
      ).rejects.toBeInstanceOf(ApplicationValidationError);
      expect(save).not.toHaveBeenCalled();
    });

    it.each([
      { name: 'New name', sellingPrice: 0 },
      { name: '', sellingPrice: 35000 },
      { category: 'OTHER' as ProductCategory },
      { name: null },
    ])(
      'does not leak partial changes for invalid mixed updates %j',
      async (changes) => {
        // A reference-returning repository exposes accidental in-place mutations.
        jest.spyOn(products, 'findById').mockResolvedValue(existing);
        const save = jest.spyOn(products, 'save');
        const before = properties(existing);
        await expect(
          update.execute({
            actor: manager,
            productId,
            changes: changes as ProductChanges,
          }),
        ).rejects.toBeInstanceOf(ProductValidationError);
        expect(properties(existing)).toEqual(before);
        expect(save).not.toHaveBeenCalled();
        expect(products.records.get(productId)).toEqual(before);
      },
    );

    it('retains timestamps when the supplied values have not changed', async () => {
      const output = await update.execute({
        actor: manager,
        productId,
        changes: { name: existing.name, sellingPrice: existing.sellingPrice },
      });
      expect(output.updatedAt).toEqual(createdAt);
    });

    it('leaves previous output snapshots independent of current menu changes', async () => {
      const prior = await internalGet.execute({
        productId,
        caller: { serviceName: 'order' },
      });
      await update.execute({
        actor: manager,
        productId,
        changes: { name: 'New name', sellingPrice: 35000 },
      });
      expect(prior).toEqual({
        id: productId,
        name: productInfo.name,
        sellingPrice: 30000,
        status: ProductStatus.AVAILABLE,
      });
      expect(
        await internalGet.execute({
          productId,
          caller: { serviceName: 'order' },
        }),
      ).toEqual({
        id: productId,
        name: 'New name',
        sellingPrice: 35000,
        status: ProductStatus.AVAILABLE,
      });
    });
  });

  describe('change status (UC-M04)', () => {
    it('disables and re-enables selling without changing product information', async () => {
      const disabled = await changeStatus.execute({
        actor: manager,
        productId,
        status: ProductStatus.UNAVAILABLE,
      });
      expect(disabled).toEqual({
        ...properties(existing),
        status: ProductStatus.UNAVAILABLE,
        updatedAt: changedAt,
      });
      const enabled = await changeStatus.execute({
        actor: manager,
        productId,
        status: ProductStatus.AVAILABLE,
      });
      expect(enabled.status).toBe(ProductStatus.AVAILABLE);
      expect((await products.findById(productId))!.isAvailable()).toBe(true);
    });

    it('keeps updatedAt for an already requested status', async () => {
      expect(
        (
          await changeStatus.execute({
            actor: manager,
            productId,
            status: ProductStatus.AVAILABLE,
          })
        ).updatedAt,
      ).toEqual(createdAt);
    });

    it.each(['OTHER', undefined, null])(
      'rejects invalid status %s without saving',
      async (status) => {
        const save = jest.spyOn(products, 'save');
        await expect(
          changeStatus.execute({
            actor: manager,
            productId,
            status: status as ProductStatus,
          }),
        ).rejects.toBeInstanceOf(ProductValidationError);
        expect(save).not.toHaveBeenCalled();
      },
    );
  });

  describe('internal product for Order', () => {
    it.each([ProductStatus.AVAILABLE, ProductStatus.UNAVAILABLE])(
      'returns only current product data, including %s',
      async (status) => {
        if (status === ProductStatus.UNAVAILABLE) existing.disableSelling();
        await products.save(existing);
        expect(
          await internalGet.execute({
            productId,
            caller: { serviceName: 'order' },
          }),
        ).toEqual({
          id: productId,
          name: productInfo.name,
          sellingPrice: 30000,
          status,
        });
      },
    );

    it.each(['billing', 'menu', 'table', 'Order', 'order-service', 'MANAGER'])(
      'rejects service %s before reading products',
      async (serviceName) => {
        const find = jest.spyOn(products, 'findById');
        await expect(
          internalGet.execute({ productId, caller: { serviceName } }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        expect(find).not.toHaveBeenCalled();
      },
    );

    it('requires a verified caller identity', async () => {
      await expect(
        internalGet.execute({ productId, caller: { serviceName: '' } }),
      ).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });

  const publicOperations = [
    'list',
    'get',
    'create',
    'update',
    'status',
  ] as const;
  function executePublic(
    operation: (typeof publicOperations)[number],
    actor = manager,
  ) {
    switch (operation) {
      case 'list':
        return list.execute({ actor });
      case 'get':
        return get.execute({ actor, productId });
      case 'create':
        return create.execute({ actor, ...productInfo });
      case 'update':
        return update.execute({
          actor,
          productId,
          changes: { name: 'New name' },
        });
      case 'status':
        return changeStatus.execute({
          actor,
          productId,
          status: ProductStatus.UNAVAILABLE,
        });
    }
  }

  describe.each(publicOperations)(
    '%s authorization and failures',
    (operation) => {
      it('rejects a locked account before repository access', async () => {
        users.accounts.set(manager.userId, {
          id: manager.userId,
          role: 'MANAGER',
          status: 'LOCKED',
        });
        const find = jest.spyOn(products, 'findById');
        const findAll = jest.spyOn(products, 'findAll');
        const save = jest.spyOn(products, 'save');
        await expect(executePublic(operation)).rejects.toBeInstanceOf(
          AccountLockedError,
        );
        expect(find).not.toHaveBeenCalled();
        expect(findAll).not.toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
      });

      it('rejects an absent or missing identity', async () => {
        await expect(
          executePublic(operation, { userId: '' }),
        ).rejects.toBeInstanceOf(UnauthorizedError);
        await expect(
          executePublic(operation, null as unknown as UserActor),
        ).rejects.toBeInstanceOf(UnauthorizedError);
        users.accounts.delete(manager.userId);
        await expect(executePublic(operation)).rejects.toBeInstanceOf(
          UnauthorizedError,
        );
      });

      it('fails closed on User dependency failures without exposing the cause', async () => {
        jest
          .spyOn(users, 'getAuthStatus')
          .mockRejectedValue(new Error('upstream diagnostic'));
        const save = jest.spyOn(products, 'save');
        await expect(executePublic(operation)).rejects.toEqual(
          new DependencyUnavailableError(),
        );
        expect(save).not.toHaveBeenCalled();
      });

      it.each([
        { id: 'wrong', role: 'MANAGER', status: 'ACTIVE' },
        { id: manager.userId, role: 'OTHER', status: 'ACTIVE' },
        { id: manager.userId, role: 'MANAGER', status: 'OTHER' },
      ])(
        'fails closed for invalid current account data %j',
        async (account) => {
          jest
            .spyOn(users, 'getAuthStatus')
            .mockResolvedValue(account as UserAuthStatus);
          await expect(executePublic(operation)).rejects.toBeInstanceOf(
            DependencyUnavailableError,
          );
        },
      );

      it('fetches current authorization on every invocation', async () => {
        const lookup = jest.spyOn(users, 'getAuthStatus');
        await executePublic(operation);
        users.accounts.set(manager.userId, {
          id: manager.userId,
          role: 'MANAGER',
          status: 'LOCKED',
        });
        await expect(executePublic(operation)).rejects.toBeInstanceOf(
          AccountLockedError,
        );
        expect(lookup).toHaveBeenCalledTimes(2);
        expect(lookup).toHaveBeenLastCalledWith(manager.userId);
      });
    },
  );

  it.each(['create', 'update', 'status'] as const)(
    'rejects STAFF for %s, using the current role',
    async (operation) => {
      users.accounts.set(manager.userId, {
        id: manager.userId,
        role: 'STAFF',
        status: 'ACTIVE',
      });
      const save = jest.spyOn(products, 'save');
      await expect(executePublic(operation)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      expect(save).not.toHaveBeenCalled();
    },
  );

  it.each(['get', 'update', 'status', 'internal'] as const)(
    'reports PRODUCT_NOT_FOUND for %s',
    async (operation) => {
      products.records.clear();
      const promise =
        operation === 'internal'
          ? internalGet.execute({ productId, caller: { serviceName: 'order' } })
          : executePublic(operation);
      await expect(promise).rejects.toEqual(
        new ProductNotFoundError(productId),
      );
    },
  );

  it.each(['list', 'get', 'update', 'status', 'internal'] as const)(
    'propagates repository read failures for %s without treating them as absence',
    async (operation) => {
      const failure = new Error('repository unavailable');
      jest.spyOn(products, 'findById').mockRejectedValue(failure);
      jest.spyOn(products, 'findAll').mockRejectedValue(failure);
      const save = jest.spyOn(products, 'save');
      const promise =
        operation === 'internal'
          ? internalGet.execute({ productId, caller: { serviceName: 'order' } })
          : executePublic(operation);
      await expect(promise).rejects.toBe(failure);
      expect(save).not.toHaveBeenCalled();
    },
  );

  it.each(['create', 'update', 'status'] as const)(
    'propagates failed persistence for %s and leaves loaded state untouched',
    async (operation) => {
      jest.spyOn(products, 'findById').mockResolvedValue(existing);
      const before = properties(existing);
      const failure = new Error('save failed');
      jest.spyOn(products, 'save').mockRejectedValue(failure);
      await expect(executePublic(operation)).rejects.toBe(failure);
      expect(properties(existing)).toEqual(before);
      expect(products.records.get(productId)).toEqual(before);
    },
  );
});
