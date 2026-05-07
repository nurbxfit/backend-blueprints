import { Hono } from 'hono'
import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { tenants } from './schema'
import { TenantRepository } from './repository'
import type { AppCtx, RouteContractSpec, TSchemaDefinition } from './types'

const FindOptionsSchema = z.object({
  filters: z.preprocess(
    (v) => {
      if (typeof v === 'string') {
        try { return JSON.parse(v) } catch { return undefined }
      }
      return v
    },
    z.record(z.string(), z.unknown()).optional()
  ),
  sort: z.preprocess(
    (v) => {
      if (typeof v === 'string') {
        try { return JSON.parse(v) } catch { return undefined }
      }
      return v
    },
    z.array(z.object({
      field: z.string(),
      order: z.enum(['asc', 'desc']),
    })).optional()
  ),
  page: z.coerce.number().int().positive().optional().default(1),
  pageSize: z.coerce.number().int().positive().max(100).optional().default(20),
})

const TenantRowSchema = createSelectSchema(tenants)
const TenantInsertSchema = createInsertSchema(tenants).omit({
  id: true,
  created_at: true,
  updated_at: true,
})
const TenantUpdateSchema = TenantInsertSchema.partial()
const PaginatedResponseSchema = <T extends z.ZodType>(rowSchema: T) =>
  z.object({ data: z.array(rowSchema), total: z.number() })

const ErrorSchema = z.object({ error: z.string() })

const ListTenantsSchema: TSchemaDefinition = {
  query: FindOptionsSchema,
}

const CreateTenantSchema: TSchemaDefinition = {
  body: TenantInsertSchema,
}

const GetTenantSchema: TSchemaDefinition = {
  params: z.object({ id: z.string() }),
}

const UpdateTenantSchema: TSchemaDefinition = {
  params: z.object({ id: z.string() }),
  body: TenantUpdateSchema,
}

const DeleteTenantSchema: TSchemaDefinition = {
  params: z.object({ id: z.string() }),
}

const contracts = [
  {
    method: 'get' as const,
    path: '/',
    validations: {
      request: ListTenantsSchema,
      response: { 200: PaginatedResponseSchema(TenantRowSchema) },
    },
    handler: async ({ ctx, data }) => {
      const dbConn = ctx.get('db')
      const repo = new TenantRepository(dbConn)
      const { page, pageSize, ...restQuery } = data.query ?? {}
      const result = await repo.find({
        ...restQuery,
        pagination: page ? { page, pageSize } : undefined,
      })
      return { status: 200, body: result }
    },
  } satisfies RouteContractSpec<typeof ListTenantsSchema, AppCtx>,
  {
    method: 'post' as const,
    path: '/',
    validations: {
      request: CreateTenantSchema,
      response: { 201: TenantRowSchema },
    },
    handler: async ({ ctx, data }) => {
      const dbConn = ctx.get('db')
      const repo = new TenantRepository(dbConn)
      const tenant = await repo.create({ ...data.body, id: crypto.randomUUID() })
      return { status: 201, body: tenant }
    },
  } satisfies RouteContractSpec<typeof CreateTenantSchema, AppCtx>,
  {
    method: 'get' as const,
    path: '/:id',
    validations: {
      request: GetTenantSchema,
      response: { 200: TenantRowSchema, 404: ErrorSchema },
    },
    handler: async ({ ctx, data }) => {
      const dbConn = ctx.get('db')
      const repo = new TenantRepository(dbConn)
      const tenant = await repo.findOne(data.params.id)
      if (!tenant) return { status: 404, body: { error: 'Not found' } }
      return { status: 200, body: tenant }
    },
  } satisfies RouteContractSpec<typeof GetTenantSchema, AppCtx>,
  {
    method: 'put' as const,
    path: '/:id',
    validations: {
      request: UpdateTenantSchema,
      response: { 200: TenantRowSchema, 404: ErrorSchema },
    },
    handler: async ({ ctx, data }) => {
      const dbConn = ctx.get('db')
      const repo = new TenantRepository(dbConn)
      const tenant = await repo.update(data.params.id, data.body)
      if (!tenant) return { status: 404, body: { error: 'Not found' } }
      return { status: 200, body: tenant }
    },
  } satisfies RouteContractSpec<typeof UpdateTenantSchema, AppCtx>,
  {
    method: 'delete' as const,
    path: '/:id',
    validations: {
      request: DeleteTenantSchema,
      response: { 200: TenantRowSchema, 404: ErrorSchema },
    },
    handler: async ({ ctx, data }) => {
      const dbConn = ctx.get('db')
      const repo = new TenantRepository(dbConn)
      const tenant = await repo.delete(data.params.id)
      if (!tenant) return { status: 404, body: { error: 'Not found' } }
      return { status: 200, body: tenant }
    },
  } satisfies RouteContractSpec<typeof DeleteTenantSchema, AppCtx>,
]

export function createTenantRoutes(app: Hono) {
  const router = new Hono()

  for (const spec of contracts) {
    router[spec.method](spec.path, async (c) => {
      let validated: any = {}
      try {
        if (spec.validations?.request?.params) {
          const r = spec.validations.request.params.safeParse(c.req.param())
          if (!r.success) return c.json({ error: 'Validation failed', details: r.error.issues }, 400)
          validated.params = r.data
        }
        if (spec.validations?.request?.query) {
          const r = spec.validations.request.query.safeParse(c.req.query())
          if (!r.success) return c.json({ error: 'Validation failed', details: r.error.issues }, 400)
          validated.query = r.data
        }
        if (spec.validations?.request?.body) {
          let rawBody: unknown
          try { rawBody = await c.req.json() }
          catch { return c.json({ error: 'Invalid JSON' }, 400) }
          const r = spec.validations.request.body.safeParse(rawBody)
          if (!r.success) return c.json({ error: 'Validation failed', details: r.error.issues }, 400)
          validated.body = r.data
        }
      } catch {
        return c.json({ error: 'Internal server error' }, 500)
      }

      if (spec.hooks?.before) validated = await spec.hooks.before(validated)

      let response: { status: number; body: unknown }
      try {
        response = await spec.handler({ ctx: c, data: validated })
      } catch (e: any) {
        console.error('Handler error:', e.message)
        return c.json({ error: 'Internal server error' }, 500)
      }

      if (spec.hooks?.after) response.body = await spec.hooks.after(response.body)

      if (spec.validations?.response) {
        const schema = spec.validations.response[response.status]
        if (!schema) return c.json({ error: 'Internal server error' }, 500)
        const result = schema.safeParse(response.body)
        if (!result.success) {
          console.error('Response validation failed:', result.error.issues)
          return c.json({ error: 'Internal server error' }, 500)
        }
        return c.json(result.data, response.status)
      }

      return c.json(response.body, response.status)
    })
  }

  app.route('/tenants', router)
  return app
}
