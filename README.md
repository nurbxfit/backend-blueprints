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
```

### Pattern 2: Schema & Factory — Route Contracts (Recommended)

```ts
// Define Zod schemas — DO NOT annotate with : TSchemaDefinition (breaks inference)
const ListTenantsSchema = { query: FindOptionsSchema }

const ListTenants = defineHonoRouteContract({
  method: 'get',
  path: '/',
  validations: {
    request: ListTenantsSchema,
    response: { 200: createPaginatedResponseSchema(tenantTable) },
  },
  handler: async ({ ctx, data }) => {
    // data.query is correctly inferred as { page: number; pageSize: number }
    // data.params is undefined (not defined in schema)
    const repo = new TenantRepository(ctx.get('db'))
    return { status: 200, body: await repo.find(data.query) }
  },
})

// Register all contracts
registerHonoRoutes(router, [ListTenants, CreateTenant, UpdateTenant, DeleteTenant])
```

### Wiring It All Together

```
HTTP Request
  → Framework (Hono / Express / Fastify)
    → Route Contract (validate → hook → handler → validate response)
      → IUseCase (business logic, optional)
        → Repository (ORM-agnostic CRUD)
          → Database
```

See [examples/hono-drizzle-full/](examples/hono-drizzle-full/) and [examples/express-drizzle-full/](examples/express-drizzle-full/) for complete working setups.

## Architecture

```
backend-blueprints/
├── skills/
│   ├── api-adapter-pattern/     # Framework-agnostic request layer
│   ├── repository-pattern/      # ORM-agnostic data access
│   └── schema-factory-pattern/  # Convention-driven CRUD + Route Contracts
└── examples/
    ├── hono-drizzle-full/       # Hono + Drizzle + SQLite (25 passing tests)
    └── express-drizzle-full/    # Express + Drizzle + SQLite (25 passing tests)
```

Each example follows the domain-driven structure:

```
src/
├── core/
│   ├── types.ts            # RouteContract types + framework-specific factories
│   └── repository.ts       # DrizzleRepository abstract base class
├── db/
│   ├── index.ts            # Database connection
│   └── schema.ts           # Drizzle table definitions
└── [entity]/
    ├── [entity].schema.ts  # Zod schemas (drizzle-zod generated + request schemas)
    ├── [entity].repository.ts
    └── [entity].routes.ts  # Route contracts + route registration
```

## Key Design Principles

1. **Framework-agnostic core** — business logic never imports Hono, Express, or Fastify
2. **Type-safe everywhere** — generics flow through the entire stack for IDE autocomplete
3. **Convention over configuration** — sensible defaults with escape hatches
4. **Composable patterns** — each pattern works standalone or combined

### Critical Type Inference Rule

```ts
// ❌ BAD — annotation widens type, TInferredRequestShape sees z.ZodType | undefined
const MySchema: TSchemaDefinition = { query: FindOptionsSchema }

// ✅ GOOD — no annotation, literal type preserved for inference
const MySchema = { query: FindOptionsSchema }
```

See the [Schema & Factory skill](skills/schema-factory-pattern/SKILL.md) for the full explanation.

## Using with AI Agents

See [PROMPTS.md](PROMPTS.md) for ready-to-use prompts and tips for generating code with this project's patterns.

## License

MIT
