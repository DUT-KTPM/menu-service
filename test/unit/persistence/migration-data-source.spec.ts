describe('migration CLI DataSource (offline)', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('uses only the direct endpoint and remains disconnected on import', async () => {
    process.env.DATABASE_ENABLED = 'false';
    process.env.DATABASE_URL =
      'postgresql://runtime.invalid/neondb?sslmode=require';
    process.env.DIRECT_DATABASE_URL =
      'postgresql://direct.invalid/neondb?sslmode=verify-full';
    await jest.isolateModulesAsync(async () => {
      const { default: source } =
        await import('../../../src/infrastructure/persistence/migration-data-source');
      expect(source.isInitialized).toBe(false);
      expect(source.options).toMatchObject({
        type: 'postgres',
        url: 'postgresql://direct.invalid/neondb',
        ssl: { rejectUnauthorized: true },
        synchronize: false,
        migrationsRun: false,
        logging: false,
      });
      expect(source.options.entities).toHaveLength(1);
      expect(source.options.migrations).toHaveLength(1);
    });
  });

  it('does not fall back to the runtime endpoint when direct configuration is missing', async () => {
    process.env.DATABASE_URL =
      'postgresql://runtime.invalid/neondb?sslmode=verify-full';
    delete process.env.DIRECT_DATABASE_URL;
    await expect(
      jest.isolateModulesAsync(async () => {
        await import('../../../src/infrastructure/persistence/migration-data-source');
      }),
    ).rejects.toThrow('DIRECT_DATABASE_URL is required');
  });
});
