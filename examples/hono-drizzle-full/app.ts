import { Hono } from 'hono'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { Database } from 'bun:sqlite'
import { createTenantRoutes } from './routes'

const sqlite = new Database('./data.db')
const db = drizzle(sqlite)

const app = new Hono<{
  Variables: {
    db: ReturnType<typeof drizzle>
  }
}>()

app.use('*', async (c, next) => {
  c.set('db', db)
  await next()
})

createTenantRoutes(app)

export default app
