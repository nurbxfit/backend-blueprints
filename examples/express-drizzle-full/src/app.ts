import express from 'express'
import { db } from './db'
import { createTenantRoutes } from './tenants/tenant.routes'

export function createApp(dbInstance: typeof db) {
  const app = express()

  app.use((req, _res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) express.json()(req, _res, next)
    else next()
  })

  app.use((req, res, next) => {
    res.locals.db = dbInstance
    next()
  })

  const router = express.Router()
  createTenantRoutes(router)
  app.use('/tenants', router)

  app.use((_err: any, _req: import('express').Request, res: import('express').Response, _next: import('express').NextFunction) => {
    if (_err instanceof SyntaxError && 'body' in _err) {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
    res.status(500).json({ error: 'Internal server error' })
  })

  return app
}

export default createApp(db)
