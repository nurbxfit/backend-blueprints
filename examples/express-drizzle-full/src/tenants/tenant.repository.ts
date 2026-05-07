import { eq } from 'drizzle-orm'
import { db as Database } from '../db'
import { DrizzleRepository } from '../core/repository'
import { tenants } from '../db/schema'

export class TenantRepository extends DrizzleRepository<{
  id: string
  name: string
  slug: string
  status: string
  created_at: Date
  updated_at: Date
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
