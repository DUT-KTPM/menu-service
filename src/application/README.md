# Product application

Pure TypeScript use cases for FR-M01–M05 / UC-M01–M04, plus the current product lookup consumed by Order. Domain code and `IProductRepository` remain unchanged. No use case is registered in AppModule yet; runtime health/Swagger still describe only the implemented technical endpoint.

- `ListProductsUseCase`: search/category/status filters, page=1/limit=20 defaults, limit<=100 and page<=2147483647. The repository performs filtering, createdAt descending sorting and pagination, returning the matching count before pagination. Omitted status includes both statuses.
- `GetProductUseCase`: full product information, including unavailable products.
- `CreateProductUseCase`: server-generated UUID through `IProductIdGenerator`; Domain creates AVAILABLE products and validates product information/price.
- `UpdateProductUseCase`: nonempty supported changes, nullable fields distinct from omitted fields, information/price updates through existing Domain behavior. Changes are applied to a detached aggregate and saved only after all validation succeeds.
- `ChangeProductStatusUseCase`: explicitly enables/disables selling, retaining the Domain's unchanged-value timestamp behavior.
- `GetInternalProductUseCase`: only the verified `order` caller, returning id/name/sellingPrice/status. UNAVAILABLE is returned normally; Order decides whether an item can be added.

Public inputs contain an actor userId, not a client role. The boundary must verify JWT signature, algorithm, issuer, audience, expiry and subject before supplying this identity. Each public invocation reads current account role/status through `IUserAuthGateway`, requires ACTIVE, and enforces MANAGER for writes or MANAGER/STAFF for reads. Missing accounts are unauthorized; locked accounts are rejected. Unavailable, malformed or mismatched User results fail closed. This port has no HTTP DTOs, tokens or transport details; a future Infrastructure adapter maps the User auth-status contract to these application values.

Internal caller identity must likewise come from a boundary that has verified service credentials. The caller name alone is not authentication. JWT/service-token verification, HTTP shape/UUID validation, request/response mapping, exception-to-HTTP mapping, concrete gateway/repository/UUID adapters and DI wiring are later work. Repository errors propagate to that boundary; they are not converted into not-found results or retried.

Outputs are plain objects with copied Date values, no Domain instances, no HTTP `{data}`/`meta` envelopes and no status codes. Presentation will map dates/envelopes according to OpenAPI. Product identity and timestamps are never accepted as editable fields. Updates affect current Menu data only and make no calls to Order/Billing or changes to their historical snapshots. No database/schema/migration is used.

Tests in `test/unit/application` instantiate the classes directly with test-only in-memory repository and fake ports. They do not prove real adapter behavior, concurrency, network authentication or database integration.
