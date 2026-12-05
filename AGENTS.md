# AGENTS.md — menu-service

## Current scope and authoritative sources

Current user-authorized scope (29/11/2026): complete menu-service according to the approved requirements and API contracts. Implementation is not restricted to initialization or Product Domain: Domain models, Application use cases, repository adapters, ORM mappings, service-owned schema/migration files, public/internal APIs, authentication/authorization integration, configuration and appropriate tests are authorized. This supersedes initialization-only restrictions in older shared instructions and reference snapshots for menu-service. Stay within this service's business boundary and the approved architecture; new features or contract changes still require coordination. Do not configure shared Nginx/Compose or initialize frontend. No automatic commit or push; user review is required.

Canonical design is GitHub DUT-KTPM/infrastructure, locally ../infrastructure/AGENTS.md and ../infrastructure/docs/. Read it when accessible. A full readable reference snapshot exists in docs/reference/ (including its AGENTS.md and all design docs), with source base commit and SHA-256 manifest in docs/reference/source-manifest.json. Read docs/reference/SOURCE.md first. Snapshots are references, not independently editable contracts or permission to implement illustrative design code. Later user instructions take precedence. Refresh canonical docs and all affected provider/consumer copies together when approved contracts change.

Before changes read requirements/ (all BR/FR/NFR), relevant use_cases/, strategic_ddd/, domain-model-design/, clean-architecture/, microservices-design/data_consistency.md and db-design/ under docs/reference/docs/. Read api-doc/api_conventions.md, integration_flows.md, README.md and these provider/consumer contracts: api-doc/menu_api.md + openapi/menu.openapi.yaml; api-doc/user_api.md + openapi/user.openapi.yaml. Order/Billing also read state-pattern-design/. OpenAPI wire contracts are authoritative; examples are not implementations.

## Business boundary and planned models

Own products, current selling prices and availability (FR-M01–M05, UC-M01–M04, BR-M01–M04). Do not own historical order prices or invoices.

Product, ProductCategory DRINK/CAKE/SNACK, ProductStatus AVAILABLE/UNAVAILABLE; IProductRepository. Category is a fixed enum, never an Entity/Repository/table/CRUD. Selling price is a positive safe integer VND. Unavailable products cannot be added to orders. Changing a product or price must not rewrite historical OrderItem/Invoice snapshots; no destructive product deletion.

## Database ownership

Only this service's independent Neon Project and its default database neondb. Owned table: products. Identical neondb names across projects do not mean shared ownership. DATABASE_URL is runtime; DIRECT_DATABASE_URL is the direct endpoint on the SAME owned project/database for explicit migrations. Use TLS with certificate verification, synchronize:false, migrationsRun:false. Never access another service's database or create cross-service FK/ORM joins. Implement ORM mappings and migration files for the approved products schema; creating migration files does not authorize running them against a live database. Do not run destructive migrations without explicit approval. Local PostgreSQL is an explicit offline fallback only, with separate databases and roles.

## API contracts and dependencies

Public: GET /api/products and /api/products/{id} (both roles); POST /api/products, PATCH /api/products/{id} and /api/products/{id}/status (MANAGER). Internal: GET /internal/products/{id} for order only; an existing unavailable product still returns 200 with its status.

User auth-status for protected requests (fail closed). Order is the consumer of current product data; do not call Order to reprice snapshots.

Implement the business APIs and Presentation DTOs against the official contracts. Preserve GET /health on 3002 and Swagger /docs, /docs-json. Health returns {data:{status:'ok',service:'menu-service'}} and checks process liveness only, including with DB disabled. Runtime Swagger must describe only implemented endpoints. Success envelopes {data}, paged lists {data,meta}; errors {error:{code,message,details}}; 204 has no body. PATCH User/Product/Table information rejects empty {} and unknown properties (minProperties:1, additionalProperties:false); optional fields alone do not enforce nonempty PATCH.

Protected APIs must enforce exact role/current ACTIVE status (fail closed), JWT RS256 30-minute validity/issuer/audience/sub and internal X-Service-Name + X-Service-Token caller allowlists. Implement the service's authentication/authorization integration; do not expose internal routes via Gateway. Pagination defaults page=1/limit=20/max=100.

## Clean Architecture and Dependency Rule

| Location | Contents | Allowed dependencies |
|---|---|---|
| src/domain | entities, value-objects, states, enums, repositories (interfaces), errors | Domain only, plain TypeScript |
| src/application | use-cases, dto (Input/Output), ports (gateway interfaces) | Application, Domain |
| src/infrastructure | config, persistence/entities/mappers/repositories/migrations, gateways, external-dtos | Infrastructure, Application, Domain |
| src/presentation | controllers, dto/requests/responses/internal, guards, decorators, filters | Presentation, Application; Domain types when necessary |
| src/app.module.ts, create-application.ts, main.ts | Composition Root/bootstrap/DI | Required layers |

Domain/Application never import NestJS, TypeORM, HTTP DTOs or concrete adapters. Repository interfaces belong to Domain; external service ports to Application. Only Infrastructure implements ORM repositories and outbound HTTP gateways. Controllers translate/validate HTTP and call Application; never call concrete persistence directly. Provider internal API DTOs belong to Presentation; outbound external-service DTOs belong to Infrastructure and are mapped to plain Application input/output. Do not import source/DTO classes from another repo. Technical service identity is injected at Composition Root, not imported by Presentation from Infrastructure.

No Domain BaseEntity. Optional BaseOrmEntity/AuditableOrmEntity are Infrastructure-only mapping helpers local to this service, never shared or TypeORM Active Record. No generic repository, event bus, CQRS or unapproved design pattern.

## Conventions and verification

Use Node.js 24.21.0 LTS, npm 11.19.0, pinned NestJS 11.2.12 and matching package-lock.json. Keep each repository independently installable/buildable; no root npm workspace/shared source. Files kebab-case, types/classes PascalCase, methods camelCase, enum values UPPER_SNAKE_CASE. Use .dto.ts for HTTP DTOs, Input/Output for Application types, .orm-entity.ts for mappings, .use-case.ts for use cases. DTOs never expose ORM objects/password hashes/secrets. DI tokens/factories belong at Composition Root.

Run npm install (npm ci when using the reviewed lock), npm run build, npm run lint, npm run format:check and npm test. npm test runs Jest projects test/unit, test/integration, test/e2e; selectors are test:unit/test:integration/test:e2e. Extend the existing scaffold tests with coverage for implemented business behavior, persistence, API validation, authorization and dependency failures. Preserve DB-free health/Swagger coverage. Test-only routes must never enter AppModule. Domain tests use pure TypeScript, Application tests fake ports, DB integration uses a separately authorized isolated owned DB. Report only checks actually executed; identify untested business/concurrency/Neon behavior explicitly.

## Prohibitions and accepted MVP limits

Do not commit .env, credentials, live connection strings, JWT keys/tokens or log their values. Only empty placeholders in .env.example. Do not enable synchronize or auto-run migrations. Do not share Domain/Infrastructure code, create nested Git repositories or add business features outside approved BR/UC.

Exactly six designed tables across five contexts. No order_operations, checkout_processes, table_release_records or aborted_checkouts. No Recovery Worker, automatic crash recovery, keyed mutex, lease, fencing, tombstone, Redis, broker, distributed lock, Saga framework or durable execution/progress API/state. Keep local transactions, optimistic/checkout locks, partial unique OPEN/table, invoice order/checkout uniqueness, atomic owner updates and basic idempotency for later implementation. No database transaction across REST. Payment already recorded is never charged again or automatically rolled back. Partial failure, process crash or delayed requests may require manual reconciliation; do not promise global ACID/exactly-once/automatic completion.
