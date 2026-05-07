import { Hono } from 'hono'
import { db } from './db'
import { createTenantRoutes } from './tenants/tenant.routes'

export function createApp(dbInstance: typeof db) {
  const app = new Hono<{
    Variables: {
      db: typeof db
    }
  }>()

  app.use('*', async (c, next) => {
    c.set('db', dbInstance)
    await next()
  })

  createTenantRoutes(app)

  return app
}

export default createApp(db)
