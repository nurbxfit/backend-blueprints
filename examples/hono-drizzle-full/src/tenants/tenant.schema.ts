import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { tenants } from '../db/schema'

export const FindOptionsSchema = z.object({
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

export const TenantRowSchema = createSelectSchema(tenants)

export const TenantInsertSchema = createInsertSchema(tenants).omit({
  id: true,
  created_at: true,
  updated_at: true,
})

export const TenantUpdateSchema = TenantInsertSchema.partial()

export const PaginatedResponseSchema = <T extends z.ZodType>(rowSchema: T) =>
  z.object({ data: z.array(rowSchema), total: z.number() })

export const ErrorSchema = z.object({ error: z.string() })
