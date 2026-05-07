import { eq, and, sql } from 'drizzle-orm'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { db as Database } from './db'
import { tenants, tenantMemberships } from './schema'

export interface FindOptions {
  filters?: Record<string, any>
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>
  pagination?: { page: number; pageSize: number }
}

export interface IRepository<T> {
  find(options: FindOptions): Promise<{ data: T[]; total: number }>
  findOne(id: string): Promise<T | null>
  create(data: Partial<T>): Promise<T>
  update(id: string, data: Partial<T>): Promise<T | null>
  delete(id: string): Promise<T | null>
}

export abstract class DrizzleRepository<T> implements IRepository<T> {
  constructor(
    protected db: typeof Database,
    protected tableSchema: SQLiteTable,
  ) {}

  async find(options: FindOptions): Promise<{ data: T[]; total: number }> {
    let query = this.db.select().from(this.tableSchema)

    if (options.filters) {
      const { $and, $or, ...fieldFilters } = options.filters
      for (const [field, value] of Object.entries(fieldFilters)) {
        if (typeof value === 'object' && value !== null) {
          const { $eq } = value as Record<string, any>
          if ($eq !== undefined) query = query.where(eq((this.tableSchema as any)[field], $eq)) as any
        } else {
          query = query.where(eq((this.tableSchema as any)[field], value)) as any
        }
      }
    }

    if (options.sort?.length) {
      const orderFns = options.sort.map(({ field, order }) =>
        order === 'asc' ? (this.tableSchema as any)[field].asc() : (this.tableSchema as any)[field].desc()
      )
      query = query.orderBy(...orderFns) as any
    }

    if (options.pagination) {
      query = query
        .limit(options.pagination.pageSize)
        .offset((options.pagination.page - 1) * options.pagination.pageSize) as any
    }

    const data = await query
    const [{ count: total }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(this.tableSchema)

    return { data: data as T[], total }
  }

  async findOne(id: string): Promise<T | null> {
    const [result] = await this.db
      .select()
      .from(this.tableSchema)
      .where(eq((this.tableSchema as any).id, id))
      .limit(1)
    return (result as T) ?? null
  }

  async create(data: Partial<T>): Promise<T> {
    const [result] = await this.db
      .insert(this.tableSchema)
      .values(data)
      .returning()
    return result as T
  }

  async update(id: string, data: Partial<T>): Promise<T | null> {
    const [result] = await this.db
      .update(this.tableSchema)
      .set(data)
      .where(eq((this.tableSchema as any).id, id))
      .returning()
    return (result as T) ?? null
  }

  async delete(id: string): Promise<T | null> {
    const existing = await this.findOne(id)
    if (!existing) return null
    await this.db.delete(this.tableSchema).where(eq((this.tableSchema as any).id, id))
    return existing
  }
}

export class TenantRepository extends DrizzleRepository<{
  id: string; name: string; slug: string; status: string;
  created_at: Date; updated_at: Date;
}> {
  constructor(db: typeof Database) {
    super(db, tenants)
  }

  async findBySlug(slug: string) {
    const [result] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1)
    return result ?? null
  }

  async getActiveTenants() {
    return this.find({
      filters: { status: { $eq: 'active' } },
      sort: [{ field: 'created_at', order: 'desc' }],
    })
  }
}

export class MembershipRepository extends DrizzleRepository<{
  id: string; tenantId: string; userId: string; roleId: string;
  created_at: Date;
}> {
  constructor(db: typeof Database) {
    super(db, tenantMemberships)
  }

  async findByUserAndTenant(userId: string, tenantId: string) {
    const [result] = await this.db
      .select()
      .from(tenantMemberships)
      .where(and(
        eq(tenantMemberships.userId, userId),
        eq(tenantMemberships.tenantId, tenantId),
      ))
      .limit(1)
    return result ?? null
  }
}
