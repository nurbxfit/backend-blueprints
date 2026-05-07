# Backend Blueprints

Production-grade architectural patterns for building type-safe, framework-agnostic backend APIs. Three composable patterns that wire together, packaged as **AI agent skills** for OpenCode, Claude Code, and other agentic tools.

| Pattern | Solves |
|---|---|
| **[API Adapter](skills/api-adapter-pattern/SKILL.md)** | Framework-agnostic request/response layer with typed permissions and multi-tenant context |
| **[Repository](skills/repository-pattern/SKILL.md)** | ORM-agnostic data access with Strapi-style query filters |
| **[Schema & Factory](skills/schema-factory-pattern/SKILL.md)** | Convention-driven CRUD generation via Route Contracts |

## Installation

### For OpenCode Users (Recommended)

Install all 3 skills into your project with one command:

```bash
npx skills add https://gitea.nurbxfit.com/personal/backend-blueprints.git
```

This copies the skill definitions into `.opencode/skills/` in your project. The agent will auto-discover them on next session.

### For Claude Code Users

Copy the skills directory into your project's Claude-compatible path:

```bash
git clone https://gitea.nurbxfit.com/personal/backend-blueprints.git
cp -r backend-blueprints/skills/* .claude/skills/
```

Or symlink for easy updates:

```bash
git clone https://gitea.nurbxfit.com/personal/backend-blueprints.git
ln -s $(pwd)/backend-blueprints/skills/* .claude/skills/
```

### Reference Source + CLI Tool

Install the npm package to use the scaffolding CLI and browse example implementations:

```bash
npm install backend-blueprints
# or
bun add backend-blueprints
```

Then use the scaffolding tool:

```bash
npx create-resource User
```

See [Tools](#tools) below for details.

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
├── tools/
│   └── create-resource.ts       # CLI scaffolding tool
├── .githooks/
│   └── pre-push                 # Protected branch guardrail
├── AGENTS.md                    # Behavioral rules for AI agents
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

## Tools

The `create-resource` CLI scaffolds a new entity following the blueprint patterns. Requires [Bun](https://bun.sh/).

```bash
# Scaffold a new entity (e.g., "User") with schema, repository, and routes
npx create-resource User

# The tool will:
# 1. Create src/user/ directory with user.schema.ts, user.repository.ts, user.routes.ts
# 2. Wire the new routes into src/app.ts
# 3. Follow all pattern conventions from the skills
```

## Using with AI Agents

This project is designed primarily as **AI agent skills** — self-contained instruction sets that agents load on-demand when building backend APIs.

### Available Skills

| Skill | When to Use |
|---|---|
| `api-adapter-pattern` | Building request/response handling, auth, permissions, multi-tenant context |
| `repository-pattern` | Creating data access layers, query filters, ORM abstraction |
| `schema-factory-pattern` | Defining route contracts, CRUD endpoints, Zod validation schemas |

### Prompt Examples

See [PROMPTS.md](PROMPTS.md) for 10 ready-to-use prompts. Quick examples:

```
# Build a full CRUD API
"Using the backend-blueprints patterns, create a complete CRUD API for 'Product' 
with Hono + Drizzle + SQLite. Include pagination, filtering, and sorting."

# Add a new entity to existing project
"Using the repository and schema-factory patterns, add a new 'Order' entity 
to my existing project. Follow the domain-driven structure."

# Migrate to a different framework
"Using the API adapter pattern, convert my Hono routes to Express 4.x 
while keeping all business logic framework-agnostic."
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

## Safety & Guardrails

This project ships with guardrails to protect against accidental destructive git operations:

### Pre-push Hook

Blocks pushes to `master`/`main` branches. Activate by running:

```bash
git config core.hooksPath .githooks
```

### Agent Behavior Rules

[`AGENTS.md`](AGENTS.md) defines behavioral constraints for AI agents working on this project:
- No force pushes to protected branches
- No bypassing git hooks
- No destructive commands without confirmation
- Minimal-impact bug fixes (no "fix + refactor")

## License

MIT
