# Hono + Drizzle Full Example

Complete wiring of all 3 blueprint patterns: Repository, API Adapter, and Route Contracts.

## Run

```bash
bun install
bun test
```

## Files

| File | Pattern |
|---|---|
| `schema.ts` | Drizzle ORM table definitions |
| `repository.ts` | Abstract `DrizzleRepository<T>` + concrete `TenantRepository` |
| `routes.ts` | Route Contracts with validation lifecycle |
| `app.ts` | Hono app with middleware chain |
| `test.ts` | 25 end-to-end assertions |
