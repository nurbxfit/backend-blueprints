import { Hono } from 'hono'
import { db } from './db'
import { createTenantRoutes } from './routes'

const app = new Hono<{
  Variables: {
    db: typeof db
  }
}>()

app.use('*', async (c, next) => {
  c.set('db', db)
  await next()
})

createTenantRoutes(app)

export default app
