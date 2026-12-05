# menu-service

CSMS NestJS service, port **3002**, with pure TypeScript Product Domain/Application, a PostgreSQL persistence adapter, authentication integration and all six contracted product endpoints. The products migration is supplied as a file only; it has not been run.

## Install and run

Use Node.js **24.21.0 LTS** and npm **11.19.0** (see .nvmrc/.node-version/package.json). Dependencies are pinned and package-lock.json is retained.

```sh
npm install
cp .env.example .env
npm run start:dev
```

On PowerShell use `Copy-Item .env.example .env`. DATABASE_ENABLED=false by default: no database or credentials needed.

```sh
npm run build
npm run start:prod
curl http://localhost:3002/health
```

Health response: `{"data":{"status":"ok","service":"menu-service"}}`. This is process liveness only, not DB readiness. Swagger UI: [localhost:3002/docs](http://localhost:3002/docs); JSON: /docs-json. Runtime Swagger describes health and the six implemented operations in the [Menu contract](docs/reference/docs/api-doc/openapi/menu.openapi.yaml), including JWT/service security, request validation and error envelopes. No global /api prefix is added to health.

## Verify

```sh
npm run build
npm run lint
npm run format:check
npm test
```

Tests cover Product Domain and Application behavior using fake ports, unit configuration boundaries, integrated validation/error filtering, and the complete DB-free health application. See [test/README.md](test/README.md).

## Architecture

- `src/domain`: Product entity, ProductCategory/ProductStatus enums, product errors and IProductRepository interface; pure TypeScript.
- `src/application`: six product use cases, plain Input/Output types, current User authorization and ID generation ports. See [Application notes](src/application/README.md) for integration boundaries.
- `src/infrastructure`: configuration, products persistence and HTTP/stub User auth-status gateways with separate external wire DTOs.
- `src/presentation`: health/public/internal product controllers, validated HTTP DTOs, response mapping, nonempty PATCH pipe, global exception filter, JWT/current-account/role guards, internal caller guard and access decorators.
- `src/app.module.ts`, `src/create-application.ts`, `src/main.ts`: Composition Root.
- `test/unit`, `test/integration`, `test/e2e`: separate Jest projects.

Domain/Application must stay independent of NestJS/ORM/HTTP DTOs. No Domain BaseEntity or shared code package. See [AGENTS.md](AGENTS.md).

## Product domain (steps 1–2)

The existing Product Domain covers FR-M03–M05 / UC-M02–M04; Application builds on it without changing its contracts. `Product.create` receives an application-supplied ID and creates an AVAILABLE product. `Product.rehydrate` validates and preserves stored identity, status and timestamps. Description and image URL default to null on creation. The name retains its supplied text and must contain 1–150 Unicode code points; sellingPrice must be an integer in 1..9007199254740991 VND. Category is DRINK, CAKE or SNACK.

Information, price and availability change through `updateInfo`, `changePrice`, `enableSelling` and `disableSelling`; `isAvailable` reports availability. Invalid updates leave the product unchanged. Timestamps are copied on input/output; successful changes update updatedAt, while unchanged values are a no-op. Product errors contain stable codes and no HTTP/framework dependencies. Presentation validates UUIDs, Unicode name length, safe integer prices, enums, strict DTO fields and nonempty information PATCH before invoking Application. Only description/imageUrl accept null; status is changed only through the status endpoint.

`PostgresProductRepository` implements `IProductRepository.findById`, `findAll` and `save`, with no destructive delete. Lists use a case-insensitive literal substring search on name, combined category/status filters, and createdAt descending order (ID descending breaks timestamp ties). Search escapes backslash, percent and underscore and binds parameters. Omitted status includes both statuses; pagination defaults to page=1/limit=20 with a maximum limit of 100. Total counts matching rows before pagination. Product updates only affect current menu data; historical order/invoice snapshots belong to their owning services.

`ProductOrmEntity` maps only `products`, including the category index and category/status/safe VND CHECK constraints. BIGINT values remain decimal strings in persistence. `ProductMapper` checks the exact integer with BigInt before converting to a Domain number and calls `Product.rehydrate` to retain identity, availability, nullable fields and timestamps. Timestamps are ordinary ORM columns supplied by Domain, with database `now()` defaults for inserts that omit them. The composition root binds `PRODUCT_REPOSITORY` to the existing Postgres adapter when DATABASE_ENABLED=true. With DB disabled it binds a rejecting provider: authenticated product requests return 503 DEPENDENCY_UNAVAILABLE while health/Swagger remain usable. There is no in-memory production fallback. ID generation and all six use-case factories are wired at the composition root; controllers call only Application.

## Database configuration

This service owns one independent Neon Project and its default **neondb**; each other service has its own project/credentials even though the database name is identical. Runtime uses DATABASE_URL only when DATABASE_ENABLED=true. Configuration verifies TLS certificates and rejects non-TLS URLs. synchronize and migrationsRun are always false. Startup never creates schema or executes migrations. DIRECT_DATABASE_URL is the non-pooler URL to the same owned project/neondb; it never falls back to DATABASE_URL. Operators must verify that both endpoints belong to that same project.

### Explicit migration (operator only)

The migration file `src/infrastructure/persistence/migrations/1795906800000-create-products.ts` creates products and its category index. The CLI entry point constructs a DataSource without initializing it on import. It reads only DIRECT_DATABASE_URL from the process environment and does not load `.env`. After separately approving execution against the owned database and securely supplying DIRECT_DATABASE_URL, run:

```sh
npm run build
npm run migration:run
```

These commands are instructions for a later operator action; no migration has been executed or tested against a database during this implementation. TypeORM manages the migration transaction and its technical migration-history table. The down migration drops products and requires separate explicit approval. Do not use schema synchronization or run the shared reference SQL.

.env.example contains empty placeholders; never commit real .env, URLs, keys or tokens. Startup errors are redacted. PostgreSQL Docker remains an explicitly configured offline fallback in the overall design; it is not provisioned here. This initialization config intentionally targets Neon/neondb; a later approved offline configuration must preserve separate local databases/roles.

## Container

```sh
docker build -t csms-menu-service .
docker run --rm -p 3002:3002 -e DATABASE_ENABLED=false csms-menu-service
```

The Dockerfile uses the same pinned Node version, separate build/runtime stages and a non-root runtime. Supply secrets only at runtime. No Nginx or overall Compose is configured in this phase.

## Canonical design

[../infrastructure/docs](../infrastructure/docs/project_structure.md) in GitHub repository [DUT-KTPM/infrastructure](https://github.com/DUT-KTPM/infrastructure) is authoritative. A complete readable snapshot is in [docs/reference](docs/reference/SOURCE.md), including all five OpenAPI files and dependencies' contracts. Its manifest records the source base commit plus per-file SHA-256 for the reviewed uncommitted changes. Update canonical documents first and refresh snapshots together; do not edit a copied contract independently. Design SQL under docs/reference is reference documentation, never an executable application migration.

Current implemented scope: Product Domain, Application, persistence files/configuration, authentication integration and six product HTTP operations (FR-M01–M05 / UC-M01–M04). No schema has been applied to a live database. Commit/push requires explicit user authorization.

## Authentication integration

`HttpUserAuthGateway` implements the existing `IUserAuthGateway`. It calls `GET /internal/users/{id}/auth-status`, sending `X-Service-Name: menu` and `X-Service-Token` from configuration. Only a strict `{data:{id,role,status}}` response for the requested UUID is accepted. A contract `404 USER_NOT_FOUND` becomes a missing user (401 at the boundary); network errors, timeout, invalid responses, redirects and all other upstream failures become redacted `503 DEPENDENCY_UNAVAILABLE`. The timeout covers headers and reading the body. No retry, fallback-to-stub or role/status cache is used.

JWT verification uses [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken), pinned at 9.0.2, plus its TypeScript development typings. These are the only added direct packages. Node's built-in fetch, AbortController and crypto handle HTTP, timeout and constant-time service-token comparison.

Configure these variables at deployment; `.env.example` contains no keys or credentials:

- `JWT_PUBLIC_KEY`: RSA public PEM, at least 2048 bits; literal `\n` sequences or actual newlines work. Never supply a private key. Missing development configuration denies protected requests with 503 while health stays usable.
- `JWT_ISSUER`, `JWT_AUDIENCE`: default to the contract's `csms-user-service` and `csms-api` when unset/empty.
- `USER_SERVICE_URL`: HTTP(S) origin, normally `http://user-service:3001`; no path, query, fragment or embedded credentials.
- `USER_SERVICE_TOKEN`: outbound token for caller **menu**, configured identically in User's caller credentials.
- `USER_SERVICE_TIMEOUT_MS`: integer 1..60000, default 3000 when omitted.
- `INTERNAL_ORDER_SERVICE_TOKEN`: inbound token for caller **order**, matching Order's outbound Menu credential. Provision separately from the Menu-to-User credential.
- `USER_SERVICE_STUB`: only the exact `true` enables the stub; default `false`. A warning is logged when enabled. Production startup refuses the stub.
- `USER_SERVICE_STUB_USERS`: optional JSON array of unique `{id,role,status}` records, used only in stub mode; absent/empty means no users. IDs must be UUIDs, roles MANAGER/STAFF, statuses ACTIVE/LOCKED. Unknown subjects are denied.

Production startup requires the public key, User origin/outbound token and inbound Order token. No connection is attempted at startup by either auth gateway. Once User implements its approved OpenAPI, set `USER_SERVICE_STUB=false` and provision its origin/token/public key; no gateway code change is needed.

Global guards are wired through factories in AppModule and deny undeclared business access by default. JWT verification pins RS256 and validates signature, issuer, audience, UUID subject, expiry, optional nbf and numeric iat/exp. Tokens must have a positive lifetime of at most 1800 seconds, cannot be future-issued, and cannot exceed 1800 seconds of age. Role claims or client role headers are never trusted. After JWT verification, User supplies the current role/status on each request; LOCKED returns `403 ACCOUNT_LOCKED` and exact role mismatches return `403 FORBIDDEN`. Application use cases retain their own existing current-account checks; controllers pass `actor: {userId: request.user.id}`. This can make a second User lookup when invoking a use case, deliberately preserving the Application contract without caching authorization.

Public controllers declare `@Roles('MANAGER', 'STAFF')` on GET `/api/products` and `/api/products/:id`; `@Roles('MANAGER')` on POST `/api/products`, PATCH `/api/products/:id` and PATCH `/api/products/:id/status`. The global guards enforce these roles. GET `/internal/products/:id` uses `@InternalServiceAuth()` and passes only the verified `request.caller` into its use case. It accepts only `X-Service-Name: order` plus the correct token; names are exact and duplicate credentials are rejected. The guard compares fixed-size SHA-256 digests with `timingSafeEqual`, including when raw token lengths differ. Internal access does not use a JWT or call User, and returns 200 for an existing UNAVAILABLE product with only id/name/sellingPrice/status. Keep internal routes off the public Gateway. `@PublicRoute()` is reserved for technical liveness; health and Swagger remain available without DB/User access.

Successful product responses are `{data}`, with paged lists `{data,meta:{page,limit,total}}`. The exception filter maps errors to `{error:{code,message,details}}`: 400 VALIDATION_ERROR, 404 PRODUCT_NOT_FOUND, 401 UNAUTHORIZED, 403 ACCOUNT_LOCKED/FORBIDDEN and 503 DEPENDENCY_UNAVAILABLE. Unexpected failures remain redacted 500 responses.

### Temporary development JWT

Generate a fresh RSA-2048 key pair and a 30-minute RS256 token for subject `4a76da5b-5465-41e4-8e68-6e3f20424e43`:

```sh
npm run dev:jwt -- --issuer csms-user-service --audience csms-api
```

Alternatively, set `JWT_ISSUER` and `JWT_AUDIENCE` in the process environment and run `npm run dev:jwt`. CLI options take precedence; both values must be nonblank. The script does not load `.env`, bootstrap NestJS or contact any DB/service. It refuses `NODE_ENV=production` before generating credentials.

Output is JSON with `token`, `publicKey` (PEM with JSON-escaped newlines) and `keyDirectory`. Each run saves fresh `private.pem` / `public.pem` files under the repository's already ignored `.cache/dev-jwt-<random>/` directory. It never prints the private key or saves the token. These are local development credentials: do not share or commit the output or keys. Remove the generated directory when finished; files are temporary by purpose and are not automatically deleted at expiry.

For PowerShell, capture clean JSON and configure the same terminal session without reading `.env`:

```powershell
$env:NODE_ENV = 'test'
$env:JWT_ISSUER = 'csms-user-service'
$env:JWT_AUDIENCE = 'csms-api'
$jwt = npm run --silent dev:jwt | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Development JWT generation failed' }
$env:JWT_PUBLIC_KEY = $jwt.publicKey
$jwt.token # Paste this token into Swagger Authorize (Bearer authentication).
$env:DATABASE_ENABLED = 'false'
$env:USER_SERVICE_STUB = 'true'
$env:USER_SERVICE_STUB_USERS = '[{"id":"4a76da5b-5465-41e4-8e68-6e3f20424e43","role":"MANAGER","status":"ACTIVE"}]'
npm run start:dev
```

`ConvertFrom-Json` restores actual PEM newlines for `JWT_PUBLIC_KEY`; copy the `public.pem` contents if configuring it manually. Use the matching token/public key together and restart the local service when changing the public key. Role/status still come from the configured User stub or User auth-status, never from this JWT. With DB disabled, authorized product operations still return 503 as described below.

### Local stub

To exercise all six APIs locally with no PostgreSQL/User service, run:

```sh
npm run test:e2e -- --testPathPatterns menu-api
npm run test:integration -- --testPathPatterns "menu-api|menu-wiring"
```

The test harness starts the actual AppModule, replaces only PRODUCT_REPOSITORY with the existing test in-memory repository, enables the configured User stub and runs real JWT/current-account/role/internal guards. It generates RSA keys and signed credentials only in process memory; no credential values are printed or saved. NODE_ENV=test prevents reading `.env`, DB is disabled, and outbound fetch is mocked. The e2e scenario creates/reads/lists/updates/disables a product, verifies the internal current price and UNAVAILABLE status, then enables it again. Integration checks cover rejected input, authorization, missing products and dependency errors. The enabled-DB wiring test replaces TypeORM initialization offline; it never connects to a database.

For a local health/Swagger process in PowerShell, without reading `.env`:

```powershell
$env:NODE_ENV = 'test'
$env:DATABASE_ENABLED = 'false'
$env:USER_SERVICE_STUB = 'true'
$env:USER_SERVICE_STUB_USERS = '[{"id":"4a76da5b-5465-41e4-8e68-6e3f20424e43","role":"MANAGER","status":"ACTIVE"}]'
npm run start:dev
```

This starts health/Swagger and logs the stub warning without contacting User or PostgreSQL. Product endpoints remain guarded: User stub mode still requires a valid RS256 JWT and public verification key; with DB disabled authorized product operations return 503. Use the test harness above for successful product API calls with an in-memory repository. Disable the User stub by removing the opt-in or setting it to `false`. No packages were added for Presentation; validation, Swagger, crypto and test libraries already existed.
