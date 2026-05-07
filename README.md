# Backend Blueprints

Production-grade architectural patterns for building type-safe, framework-agnostic backend APIs. Three composable patterns that wire together:

| Pattern | Solves |
|---|---|
| **[API Adapter](skills/api-adapter-pattern/SKILL.md)** | Framework-agnostic request/response layer with typed permissions and multi-tenant context |
| **[Repository](skills/repository-pattern/SKILL.md)** | ORM-agnostic data access with Strapi-style query filters |
| **[Schema & Factory](skills/schema-factory-pattern/SKILL.md)** | Convention-driven CRUD generation via Route Contracts |

## Quick Start

### Pattern 1: Repository (Data Access)

```ts
// Extend the abstract base with your table
class TenantRepository extends DrizzleRepository<Tenant> {
  constructor(db: Database) { super(db, tenantTable) }

  async getActive() {
    return this.find({
      filters: { status: { $eq: 'active' } },
      sort: [{ field: 'created_at', order: 'desc' }],
    })
  }
}

// Or use the factory for pure CRUD
const factory = createDrizzleRepositoryFactory(db, schemas)
const repo = factory('api::Tenant.tenant')
```

### Pattern 2: API Adapter (Request Layer)

```ts
// Convert any framework's context to a unified shape
const ctx = honoToRequestContextAdapter(c)

// Access data the same way regardless of framework
ctx.req.query   // query params
ctx.req.params  // path params
ctx.get('db')   // middleware-injected data
```

### Pattern 3: Schema & Factory (CRUD Generation)

```ts
// Option A: Route Contracts (recommended)
const ListTenants = defineHonoRouteContract({
  method: 'get', path: '/',
  validations: {
    request: { query: FindOptionsSchema },
    response: { 200: createPaginatedResponseSchema(tenantTable) },
  },
  handler: async ({ ctx, data }) => {
    const result = await new TenantRepository(ctx.get('db')).find(data.query)
    return { status: 200, body: result }
  },
})

// Option B: Schema Factory (convention-driven)
const schemas = { 'api::Tenant.tenant': defineSchema({ ... }) }
const factories = createFactory({ repository, schemas })
const { controllers, routes } = createResourceRegistry(factories, [
  { schemaName: 'api::Tenant.tenant' },
])
```

### Wiring It All Together

```
HTTP Request
  → Framework (Hono/Express/Fastify)
    → API Adapter (RequestContext)
      → Permission Middleware (typed guards)
        → Route Contract (validate → hook → handler → validate response)
          → IUseCase (business logic, optional)
            → Repository (ORM-agnostic CRUD)
              → Database
```

See [examples/hono-drizzle-full/](examples/hono-drizzle-full/) for a complete working setup.

## Architecture

```
backend-blueprints/
├── skills/
│   ├── api-adapter-pattern/     # Framework-agnostic request layer
│   ├── repository-pattern/      # ORM-agnostic data access
│   └── schema-factory-pattern/  # Convention-driven CRUD + Route Contracts
└── examples/
    └── hono-drizzle-full/       # Complete wiring example
```

## Key Design Principles

1. **Framework-agnostic core** — business logic never imports Hono, Express, or Fastify
2. **Type-safe everywhere** — generics flow through the entire stack for IDE autocomplete
3. **Convention over configuration** — sensible defaults with escape hatches
4. **Composable patterns** — each pattern works standalone or combined

## License

MIT
