import type { DataSourceOptions } from 'typeorm';
import { ProductOrmEntity } from '../persistence/entities/product.orm-entity';
import { CreateProducts1795906800000 } from '../persistence/migrations/1795906800000-create-products';
import { validateDatabaseUrl } from './environment';

type PostgresOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

export function createDatabaseOptions(
  url: unknown,
  field = 'DATABASE_URL',
): PostgresOptions {
  const parsed = new URL(validateDatabaseUrl(url, field));
  // pg connection-string sslmode can override the ssl object; use explicit verified TLS.
  parsed.searchParams.delete('sslmode');
  return {
    type: 'postgres',
    url: parsed.toString(),
    ssl: { rejectUnauthorized: true },
    synchronize: false,
    migrationsRun: false,
    entities: [ProductOrmEntity],
    migrations: [CreateProducts1795906800000],
    logging: false,
  };
}

// Options only: no DataSource initialization, schema generation or migration execution.
export function createMigrationOptions(directUrl: unknown): PostgresOptions {
  const result = createDatabaseOptions(directUrl, 'DIRECT_DATABASE_URL');
  const parsed = new URL(result.url!);
  if (parsed.hostname.includes('-pooler.'))
    throw new Error('DIRECT_DATABASE_URL must use the direct endpoint');
  return result;
}
