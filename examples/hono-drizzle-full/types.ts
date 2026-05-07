import type { Context, Hono } from 'hono'
import { z } from 'zod'

import { db } from './db'
import { ContentfulStatusCode } from 'hono/utils/http-status'

export type AppEnv = {
  Variables: {
    db: typeof db
  }
}

export type AppCtx = Context<AppEnv>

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

/**
 * Input type for the defineRouteContract factory.
 * Allows the factory to infer TSchema from the literal object
 * without requiring explicit generic binding at call sites.
 */
export type RouteContractSpecInput<
  TSchema extends TSchemaDefinition,
  TContext,
> = Omit<RouteContractSpec<TSchema, TContext>, 'validations'> & {
  validations?: {
    request?: TSchema
    response?: Record<number, z.ZodType>
  }
}

/**
 * Factory that produces a fully-typed RouteContractSpec.
 * Mirrors multi-tenant-bun's defineRouteContract pattern.
 */
export const defineRouteContract = <
    TConfig extends { Context?: unknown } = { Context: unknown },
  TSchema extends TSchemaDefinition = TSchemaDefinition,
>(
  spec: RouteContractSpecInput<TSchema, TConfig['Context']>,
): RouteContractSpec<TSchema, TConfig['Context']> => spec

/**
 * Hono-specific factory that pre-binds AppCtx.
 * Call sites never need to repeat the context type.
 */
export const defineHonoRouteContract = <TSchema extends TSchemaDefinition>(
  spec: RouteContractSpecInput<TSchema, AppCtx>,
) => defineRouteContract<{Context:AppCtx}, TSchema>(spec)

/**
 * Register a single RouteContractSpec on a Hono router.
 * Handles request validation, hooks, handler execution, and response validation.
 */
export const registerHonoRoute = (
  app: Hono,
  spec: RouteContractSpec<any, AppCtx>,
) => {
  const router = app
  router[spec.method](spec.path, async (c: AppCtx) => {
    let validated: TInferredRequestShape<any> = {
      params: undefined,
      query: undefined,
      body: undefined,
      headers: undefined,
    }

    try {
      let rawBody: unknown = undefined
      if (spec.validations?.request?.body) {
        try { rawBody = await c.req.json() }
        catch { return c.json({ error: 'Invalid JSON body' }, 400) }
      }

      const results = {
        params: spec.validations?.request?.params
          ? spec.validations.request.params.safeParse(c.req.param())
          : undefined,
        query: spec.validations?.request?.query
          ? spec.validations.request.query.safeParse(c.req.query())
          : undefined,
        body: spec.validations?.request?.body
          ? spec.validations.request.body.safeParse(rawBody)
          : undefined,
        headers: spec.validations?.request?.headers
          ? spec.validations.request.headers.safeParse(c.req.header())
          : undefined,
      }

      const errors: Record<string, z.ZodError['issues']> = {}
      for (const [key, result] of Object.entries(results)) {
        if (result && !result.success) errors[key] = result.error.issues
      }
      if (Object.keys(errors).length > 0) {
        return c.json({ error: 'Request validation failed', details: errors }, 400)
      }

      validated = {
        params: results?.params?.data,
        query: results?.query?.data,
        body: results?.body?.data,
        headers: results?.headers?.data,
      }
    } catch {
      return c.json({ error: 'Internal server error' }, 500)
    }

    if (spec.hooks?.before) {
      try { validated = await spec.hooks.before(validated) }
      catch { return c.json({ error: 'Internal server error' }, 500) }
    }

    let response: { status: number; body: unknown }
    try {
      response = await spec.handler({ ctx: c, data: validated })
    } catch (e: any) {
      console.error('Handler error:', e.message)
      return c.json({ error: 'Internal server error' }, 500)
    }

    if (spec.hooks?.after) {
      try { response.body = await spec.hooks.after(response.body) }
      catch { return c.json({ error: 'Internal server error' }, 500) }
    }

    if (spec.validations?.response) {
      const schema = spec.validations.response[response.status]
      if (!schema) return c.json({ error: 'Internal server error' }, 500)
      const result = schema.safeParse(response.body)
      if (!result.success) {
        console.error('Response validation failed:', result.error.issues)
        return c.json({ error: 'Internal server error' }, 500)
      }
      return c.json(result.data, response.status as ContentfulStatusCode)
    }

    return c.json(response.body, response.status as ContentfulStatusCode)
  })
}

/** Register multiple RouteContractSpecs at once. */
export const registerHonoRoutes = (
  app: Hono,
  specs: RouteContractSpec<any, AppCtx>[],
) => {
  specs.forEach((spec) => registerHonoRoute(app, spec))
}
