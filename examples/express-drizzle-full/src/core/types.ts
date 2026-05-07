import type { Request, Response, Router, NextFunction } from 'express'
import { z } from 'zod'

import type { db } from '../db'

export interface AppLocals {
  db: typeof db
}

export type AppReq = Request<Record<string, string>, unknown, unknown, Record<string, unknown>, AppLocals>
export type AppRes = Response<unknown, AppLocals>

export type AppCtx = { req: AppReq; res: AppRes }

export type TSchemaDefinition = {
  params?: z.ZodType
  query?: z.ZodType
  body?: z.ZodType
  headers?: z.ZodType
}

export type TInferredRequestShape<TSchema extends TSchemaDefinition> = {
  params: TSchema['params'] extends z.ZodType
    ? z.infer<TSchema['params']>
    : undefined
  query: TSchema['query'] extends z.ZodType
    ? z.infer<TSchema['query']>
    : undefined
  body: TSchema['body'] extends z.ZodType
    ? z.infer<TSchema['body']>
    : undefined
  headers: TSchema['headers'] extends z.ZodType
    ? z.infer<TSchema['headers']>
    : undefined
}

export type THandlerOptions<
  TSchema extends TSchemaDefinition,
  TContext = unknown,
> = {
  ctx: TContext
  data: TInferredRequestShape<TSchema>
}

export type RouteHandler<
  TContext = unknown,
  TSchema extends TSchemaDefinition = TSchemaDefinition,
> = (
  input: THandlerOptions<TSchema, TContext>,
) => Promise<{ status: number; body: unknown }>

export type RouteContractSpec<
  TSchema extends TSchemaDefinition = TSchemaDefinition,
  TContext = unknown,
> = {
  method: 'get' | 'post' | 'put' | 'delete' | 'patch'
  path: string
  summary?: string
  validations?: {
    request?: TSchema
    response?: Record<number, z.ZodType>
  }
  hooks?: {
    before?: (data: TInferredRequestShape<TSchema>) => typeof data | Promise<typeof data>
    after?: (body: unknown) => unknown | Promise<unknown>
  }
  handler: RouteHandler<TContext, TSchema>
}

export type RouteContractSpecInput<
  TSchema extends TSchemaDefinition,
  TContext,
> = Omit<RouteContractSpec<TSchema, TContext>, 'validations'> & {
  validations?: {
    request?: TSchema
    response?: Record<number, z.ZodType>
  }
}

export const defineRouteContract = <
  TConfig extends { Context?: unknown } = { Context: unknown },
  TSchema extends TSchemaDefinition = TSchemaDefinition,
>(
  spec: RouteContractSpecInput<TSchema, TConfig['Context']>,
): RouteContractSpec<TSchema, TConfig['Context']> => spec

export const defineExpressRouteContract = <TSchema extends TSchemaDefinition>(
  spec: RouteContractSpecInput<TSchema, AppCtx>,
) => defineRouteContract<{ Context: AppCtx }, TSchema>(spec)

export const registerExpressRoute = (
  router: Router,
  spec: RouteContractSpec<any, AppCtx>,
) => {
  const handler = async (req: AppReq, res: AppRes, _next: NextFunction) => {
    let validated: TInferredRequestShape<any> = {
      params: undefined,
      query: undefined,
      body: undefined,
      headers: undefined,
    }

    try {
      let rawBody: unknown = req.body
      const results = {
        params: spec.validations?.request?.params
          ? spec.validations.request.params.safeParse(req.params)
          : undefined,
        query: spec.validations?.request?.query
          ? spec.validations.request.query.safeParse(req.query)
          : undefined,
        body: spec.validations?.request?.body
          ? spec.validations.request.body.safeParse(rawBody)
          : undefined,
        headers: spec.validations?.request?.headers
          ? spec.validations.request.headers.safeParse(req.headers)
          : undefined,
      }

      const errors: Record<string, z.ZodError['issues']> = {}
      for (const [key, result] of Object.entries(results)) {
        if (result && !result.success) errors[key] = result.error.issues
      }
      if (Object.keys(errors).length > 0) {
        return res.status(400).json({ error: 'Request validation failed', details: errors })
      }

      validated = {
        params: results?.params?.data,
        query: results?.query?.data,
        body: results?.body?.data,
        headers: results?.headers?.data,
      }
    } catch {
      return res.status(500).json({ error: 'Internal server error' })
    }

    if (spec.hooks?.before) {
      try { validated = await spec.hooks.before(validated) }
      catch { return res.status(500).json({ error: 'Internal server error' }) }
    }

    let response: { status: number; body: unknown }
    try {
      response = await spec.handler({ ctx: { req, res }, data: validated })
    } catch (e: any) {
      console.error('Handler error:', e.message)
      return res.status(500).json({ error: 'Internal server error' })
    }

    if (spec.hooks?.after) {
      try { response.body = await spec.hooks.after(response.body) }
      catch { return res.status(500).json({ error: 'Internal server error' }) }
    }

    if (spec.validations?.response) {
      const schema = spec.validations.response[response.status]
      if (!schema) return res.status(500).json({ error: 'Internal server error' })
      const result = schema.safeParse(response.body)
      if (!result.success) {
        console.error('Response validation failed:', result.error.issues)
        return res.status(500).json({ error: 'Internal server error' })
      }
      return res.status(response.status).json(result.data)
    }

    return res.status(response.status).json(response.body)
  }

  router[spec.method](spec.path, handler)
}

export const registerExpressRoutes = (
  router: Router,
  specs: RouteContractSpec<any, AppCtx>[],
) => {
  specs.forEach((spec) => registerExpressRoute(router, spec))
}
