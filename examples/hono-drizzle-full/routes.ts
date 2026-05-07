import { Hono } from 'hono'
import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { tenants } from './schema'
import { TenantRepository } from './repository'
import type { TSchemaDefinition } from './types'
import { defineHonoRouteContract, registerHonoRoutes } from './types'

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

const ListTenantsRoute = defineHonoRouteContract({
  method: 'get',
  path: '/',
  validations: {
    request: ListTenantsSchema,
    response: { 200: PaginatedResponseSchema(TenantRowSchema) },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.get('db')
    const repo = new TenantRepository(dbConn)
    const query = data.query ?? {}
    const { page, pageSize, ...restQuery } = query
    const result = await repo.find({
      ...restQuery,
      pagination: page ? { page, pageSize } : undefined,
    })
    return { status: 200, body: result }
  },
})

const CreateTenantRoute = defineHonoRouteContract({
  method: 'post',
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
})

const GetTenantRoute = defineHonoRouteContract({
  method: 'get',
  path: '/:id',
  validations: {
    request: GetTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.get('db')
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.findOne(data.params?.id)
    if (!tenant) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: tenant }
  },
})

const UpdateTenantRoute = defineHonoRouteContract({
  method: 'put',
  path: '/:id',
  validations: {
    request: UpdateTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.get('db')
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.update(data.params?.id, data.body)
    if (!tenant) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: tenant }
  },
})

const DeleteTenantRoute = defineHonoRouteContract({
  method: 'delete',
  path: '/:id',
  validations: {
    request: DeleteTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.get('db')
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.delete(data.params?.id)
    if (!tenant) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: tenant }
  },
})

const contracts = [
  ListTenantsRoute,
  CreateTenantRoute,
  GetTenantRoute,
  UpdateTenantRoute,
  DeleteTenantRoute,
]

export function createTenantRoutes(app: Hono) {
  const router = new Hono()
  registerHonoRoutes(router, contracts)
  app.route('/tenants', router)
  return app
}
