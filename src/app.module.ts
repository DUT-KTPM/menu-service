import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ProductOrmEntity } from './infrastructure/persistence/entities/product.orm-entity';
import { PostgresProductRepository } from './infrastructure/persistence/repositories/postgres-product.repository';
import { createDatabaseOptions } from './infrastructure/config/database.config';
import { validateEnvironment } from './infrastructure/config/environment';
import { SERVICE_NAME } from './infrastructure/config/service.config';
import { HealthController } from './presentation/controllers/health.controller';

export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');

@Module({})
export class AppModule {
  static async register(): Promise<DynamicModule> {
    const config = await ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnvironment,
    });
    const environment = validateEnvironment(process.env);
    return {
      module: AppModule,
      imports: [
        config,
        ...(environment.DATABASE_ENABLED
          ? [
              TypeOrmModule.forRootAsync({
                inject: [ConfigService],
                useFactory: (settings: ConfigService) => ({
                  ...createDatabaseOptions(
                    settings.get<string>('DATABASE_URL'),
                  ),
                  retryAttempts: 1,
                  verboseRetryLog: false,
                }),
              }),
            ]
          : []),
      ],
      controllers: [HealthController],
      providers: [
        { provide: 'SERVICE_NAME', useValue: SERVICE_NAME },
        ...(environment.DATABASE_ENABLED
          ? [
              {
                provide: PRODUCT_REPOSITORY,
                inject: [DataSource],
                useFactory: (dataSource: DataSource) =>
                  new PostgresProductRepository(
                    dataSource.getRepository(ProductOrmEntity),
                  ),
              },
            ]
          : []),
      ],
    };
  }
}
