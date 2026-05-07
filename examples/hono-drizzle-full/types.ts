import type { Context } from 'hono'
import { z } from 'zod'

import { db } from './db'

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

export type RouteHandler<
  TContext = unknown,
  TSchema extends TSchemaDefinition = TSchemaDefinition,
> = (
  input: { ctx: TContext; data: TInferredRequestShape<TSchema> }
) => Promise<{ status: number; body: unknown }>

export type RouteContractSpec<
  TSchema extends TSchemaDefinition = TSchemaDefinition,
  TContext = unknown,
> = {
  method: 'get' | 'post' | 'put' | 'delete' | 'patch'
  path: string
  summary?: string
  validations?: {
    request?: TSchemaDefinition
    response?: Record<number, z.ZodType>
  }
  hooks?: {
    before?: (data: TInferredRequestShape<TSchema>) => typeof data | Promise<typeof data>
    after?: (body: unknown) => unknown | Promise<unknown>
  }
  handler: RouteHandler<TContext, TSchema>
}
