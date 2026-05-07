# Prompts for AI-Assisted Development

These prompts are designed to be used with AI coding agents (OpenCode, Cursor, Claude Code, etc.) to generate backend code using the patterns in this repository.

## Setup

Copy the `skills/` folder into your project's AI configuration directory. Then use these prompts to kick off development.

---

## 1. New Project from Scratch

> Build a backend API using Hono + Drizzle ORM + SQLite following the domain-driven structure in `skills/`. The project manages a blog with posts, authors, and tags. Use Route Contracts for type-safe CRUD with full Zod validation. Include tests.

**What the agent will do:**
- Scaffold `src/core/`, `src/db/`, and `src/` entity folders
- Create Route Contracts for all CRUD operations
- Wire everything into `app.ts`
- Generate a test suite

---

## 2. Add a New Resource

> Add a new resource called `todo` to the project at `./src/`. It should have title, description, completed, and due_date fields. Follow the domain-driven structure: create `src/todo/todo.schema.ts`, `src/todo/todo.repository.ts`, and `src/todo/todo.routes.ts` with Route Contracts. Wire the routes into `src/app.ts`.

**Or use the tool:**
```bash
bun run tools/create-resource.ts --entity todo --dir ./my-project
```
Then edit `src/db/schema.ts` to add the table definition.

---

## 3. Add Authentication Middleware

> Add JWT authentication middleware to the project. Create a middleware that verifies a Bearer token, extracts the userId, and stores it in the request context. Apply it to all tenant routes except GET.

---

## 4. Add Multi-Tenant Support

> Add multi-tenant middleware. Extract tenant ID from `x-tenant-id` header, validate the user has a membership in that tenant, and inject tenant context (tenantId, userId, roleId) into each request. Use the Repository pattern with tenant-scoped queries.

---

## 5. Add Use Case Layer

> Create a `IUseCase` interface and implement an `AssignUserToTenant` use case. It should check if the user and tenant exist, verify they're not already a member, then create a membership. Use it in the Route Contract handler instead of calling the repository directly.

---

## 6. Migrate from Hono to Express

> Migrate the project from Hono to Express while keeping the same domain-driven structure, Route Contracts, and repository pattern. Update `src/core/types.ts` with Express-specific context types and factories.

---

## 7. Add Pagination, Filtering, and Sorting

> Update the `find` endpoint to support Strapi-style query parameters: `filters[field][$eq]=value`, `sort=field:asc`, `page=1&pageSize=10`. Use `qs` for parsing and Zod for validation. The repository already supports these — wire them up in the route contract.

---

## 8. Add Response Validation

> Add per-status response validation to all routes. For 200 responses, validate against the select schema. For 201, validate against the insert schema. For 404, validate against `z.object({ error: z.string() })`. The adapter already handles this — just add the validation schemas.

---

## 9. Switch from SQLite to PostgreSQL

> Migrate the database from SQLite to PostgreSQL using Drizzle ORM. Update `src/db/index.ts` to use `drizzle-orm/node-postgres`, update the connection string, and adjust any SQLite-specific types (like `integer('created_at', { mode: 'timestamp' })`) to PostgreSQL equivalents.

---

## 10. Generate OpenAPI Documentation

> Generate an OpenAPI spec from the existing Route Contracts. Each contract has `method`, `path`, request validation schemas, and response validation schemas. Extract these to produce a valid OpenAPI 3.0 JSON document.

---

## Tips for Best Results

1. **Reference skills** — Point the agent to the relevant skill file when starting:
   > Use the patterns from `skills/schema-factory-pattern/SKILL.md` to create CRUD routes for...

2. **Be specific about framework** — Always name the framework:
   > "Build with Hono" not "Build an API"

3. **Mention type inference** — If the agent generates schemas, remind it:
   > Don't use `: TSchemaDefinition` annotations on schema constants

4. **Iterate** — Start with one entity, verify it works, then add more:
   > "Add just the `tenant` resource first"

5. **Use the tool** — For new entities, prefer `create-resource` over prompting:
   > `bun run tools/create-resource.ts --entity user --dir ./my-project`
