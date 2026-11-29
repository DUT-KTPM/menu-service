import { DynamicModule, Logger, Module } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ProductOrmEntity } from './infrastructure/persistence/entities/product.orm-entity';
import { PostgresProductRepository } from './infrastructure/persistence/repositories/postgres-product.repository';
import { createDatabaseOptions } from './infrastructure/config/database.config';
import { validateEnvironment } from './infrastructure/config/environment';
import { SERVICE_NAME } from './infrastructure/config/service.config';
import { HealthController } from './presentation/controllers/health.controller';
import type { IUserAuthGateway } from './application/ports/user-auth.gateway.interface';
import { readAuthConfiguration } from './infrastructure/config/auth.config';
import { HttpUserAuthGateway } from './infrastructure/gateways/http-user-auth.gateway';
import { StubUserAuthGateway } from './infrastructure/gateways/stub-user-auth.gateway';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard';
import { RolesGuard } from './presentation/guards/roles.guard';
import { InternalServiceAuthGuard } from './presentation/guards/internal-service-auth.guard';

export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');
export const USER_AUTH_GATEWAY = Symbol('USER_AUTH_GATEWAY');

@Module({})
export class AppModule {
  static async register(): Promise<DynamicModule> {
    const config = await ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      // Retain adapter settings from dotenv alongside normalized core config.
      validate: (input: Record<string, unknown>) => ({
        ...input,
        ...validateEnvironment(input),
      }),
    });
    const environment = validateEnvironment(process.env);
    const auth = readAuthConfiguration(process.env);
    if (auth.stub)
      Logger.warn(
        'USER_SERVICE_STUB is enabled. Configured development identities replace User auth-status; do not deploy this mode.',
        'MenuAuth',
      );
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
      exports: [
        USER_AUTH_GATEWAY,
        JwtAuthGuard,
        RolesGuard,
        InternalServiceAuthGuard,
      ],
      providers: [
        { provide: 'SERVICE_NAME', useValue: SERVICE_NAME },
        {
          provide: USER_AUTH_GATEWAY,
          useFactory: (): IUserAuthGateway =>
            auth.stub
              ? new StubUserAuthGateway(auth.stubUsers)
              : new HttpUserAuthGateway(auth),
        },
        {
          provide: JwtAuthGuard,
          inject: [USER_AUTH_GATEWAY, Reflector],
          useFactory: (users: IUserAuthGateway, reflector: Reflector) =>
            new JwtAuthGuard(auth, users, reflector),
        },
        {
          provide: RolesGuard,
          inject: [Reflector],
          useFactory: (reflector: Reflector) => new RolesGuard(reflector),
        },
        {
          provide: InternalServiceAuthGuard,
          inject: [Reflector],
          useFactory: (reflector: Reflector) =>
            new InternalServiceAuthGuard(auth.orderToken, reflector),
        },
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: APP_GUARD, useExisting: RolesGuard },
        { provide: APP_GUARD, useExisting: InternalServiceAuthGuard },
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
