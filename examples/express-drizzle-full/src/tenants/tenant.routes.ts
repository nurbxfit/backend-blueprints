import { Router } from 'express'
import { z } from 'zod'
import { defineExpressRouteContract, registerExpressRoutes } from '../core/types'
import { TenantRepository } from './tenant.repository'
import {
  FindOptionsSchema,
  TenantRowSchema,
  TenantInsertSchema,
  TenantUpdateSchema,
  PaginatedResponseSchema,
  ErrorSchema,
} from './tenant.schema'

const ListTenantsSchema = { query: FindOptionsSchema }
const CreateTenantSchema = { body: TenantInsertSchema }
const GetTenantSchema = { params: z.object({ id: z.string() }) }
const UpdateTenantSchema = { params: z.object({ id: z.string() }), body: TenantUpdateSchema }
const DeleteTenantSchema = { params: z.object({ id: z.string() }) }

const ListTenantsRoute = defineExpressRouteContract({
  method: 'get',
  path: '/',
  validations: {
    request: ListTenantsSchema,
    response: { 200: PaginatedResponseSchema(TenantRowSchema) },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.res.locals.db
    const repo = new TenantRepository(dbConn)
    const query = data.query
    const { page, pageSize, ...restQuery } = query
    const result = await repo.find({
      ...restQuery,
      pagination: page ? { page, pageSize } : undefined,
    })
    return { status: 200, body: result }
  },
})

const CreateTenantRoute = defineExpressRouteContract({
  method: 'post',
  path: '/',
  validations: {
    request: CreateTenantSchema,
    response: { 201: TenantRowSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.res.locals.db
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.create({ ...data.body, id: crypto.randomUUID() })
    return { status: 201, body: tenant }
  },
})

const GetTenantRoute = defineExpressRouteContract({
  method: 'get',
  path: '/:id',
  validations: {
    request: GetTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.res.locals.db
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.findOne(data.params?.id)
    if (!tenant) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: tenant }
  },
})

const UpdateTenantRoute = defineExpressRouteContract({
  method: 'put',
  path: '/:id',
  validations: {
    request: UpdateTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.res.locals.db
    const repo = new TenantRepository(dbConn)
    const tenant = await repo.update(data.params?.id, data.body)
    if (!tenant) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: tenant }
  },
})

const DeleteTenantRoute = defineExpressRouteContract({
  method: 'delete',
  path: '/:id',
  validations: {
    request: DeleteTenantSchema,
    response: { 200: TenantRowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ctx.res.locals.db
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

export function createTenantRoutes(router: Router) {
  registerExpressRoutes(router, contracts)
  return router
}
