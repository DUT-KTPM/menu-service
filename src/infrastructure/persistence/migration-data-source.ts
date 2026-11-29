import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { createMigrationOptions } from '../config/database.config';

// CLI entry point only; no dotenv loading, connection or migration on import.
// The operator supplies DIRECT_DATABASE_URL through the process environment.
export default new DataSource(
  createMigrationOptions(process.env.DIRECT_DATABASE_URL),
);
