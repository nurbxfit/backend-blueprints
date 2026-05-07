#!/usr/bin/env bun
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

const args = Bun.argv.slice(2)
const entityFlag = args.indexOf('--entity')
const dirFlag = args.indexOf('--dir')

const entityName = entityFlag > -1 ? args[entityFlag + 1] : null
const targetDir = dirFlag > -1 ? resolve(args[dirFlag + 1]) : resolve('.')

if (!entityName) {
  console.log('Usage: bun create-resource.ts --entity <name> [--dir <path>]')
  console.log('')
  console.log('Generates schema, repository, and route contracts for a new resource.')
  console.log('')
  console.log('Options:')
  console.log('  --entity <name>   Resource name (e.g., todo, product, user)')
  console.log('  --dir <path>      Project root directory (default: .)')
  console.log('')
  console.log('Examples:')
  console.log('  bun run create-resource.ts --entity todo')
  console.log('  bun run create-resource.ts --entity todo --dir ./my-project')
  process.exit(1)
}

const srcDir = join(targetDir, 'src')
const dbIndex = join(srcDir, 'db', 'index.ts')
const dbSchema = join(srcDir, 'db', 'schema.ts')
const appFile = join(srcDir, 'app.ts')

if (!existsSync(dbIndex)) {
  console.error(`Error: ${dbIndex} not found. Is this a backend-blueprints project?`)
  process.exit(1)
}

if (!existsSync(dbSchema)) {
  console.error(`Error: ${dbSchema} not found. Is this a backend-blueprints project?`)
  process.exit(1)
}

const entityDir = join(srcDir, entityName)
if (existsSync(entityDir)) {
  console.error(`Error: ${entityDir} already exists.`)
  process.exit(1)
}

const isHono = existsSync(join(srcDir, 'core', 'types.ts')) &&
  readFileSync(join(srcDir, 'core', 'types.ts'), 'utf-8').includes('Hono')

const framework = isHono ? 'hono' : 'express'
const PascalCase = entityName.charAt(0).toUpperCase() + entityName.slice(1)
const camelCase = entityName.charAt(0).toLowerCase() + entityName.slice(1)
const snakeCase = entityName.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/-/g, '_')

console.log(`📦 Creating resource "${entityName}" for ${framework} project at ${targetDir}`)

mkdirSync(join(entityDir), { recursive: true })

const schemaFile = join(entityDir, `${camelCase}.schema.ts`)
const repoFile = join(entityDir, `${camelCase}.repository.ts`)
const routesFile = join(entityDir, `${camelCase}.routes.ts`)

writeFileSync(schemaFile, generateSchema(PascalCase, camelCase, snakeCase, framework))
writeFileSync(repoFile, generateRepo(PascalCase, camelCase, snakeCase))
writeFileSync(routesFile, generateRoutes(PascalCase, camelCase, snakeCase, framework))

patchAppTs(appFile, camelCase, PascalCase, framework)

console.log(`✅ Created src/${entityName}/${camelCase}.schema.ts`)
console.log(`✅ Created src/${entityName}/${camelCase}.repository.ts`)
console.log(`✅ Created src/${entityName}/${camelCase}.routes.ts`)
console.log(`✅ Wired ${camelCase} routes into src/app.ts`)
console.log('')
console.log('Next steps:')
console.log('  1. Edit src/db/schema.ts to add the table definition')
console.log('  2. Update src/db/schema.ts imports if needed')
console.log('  3. Customize Zod schemas in src/' + entityName + '/' + camelCase + '.schema.ts')
console.log('  4. Run your tests to verify')

function generateSchema(pascal: string, camel: string, snake: string, fw: string): string {
  const importPath = fw === 'hono'
    ? `import { createInsertSchema, createSelectSchema } from 'drizzle-zod'`
    : `import { createInsertSchema, createSelectSchema } from 'drizzle-zod'`
  
  return `import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { ${camel}s } from '../db/schema'

export const FindOptionsSchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  pageSize: z.coerce.number().int().positive().max(100).optional().default(20),
})

export const ${pascal}RowSchema = createSelectSchema(${camel}s)

export const ${pascal}InsertSchema = createInsertSchema(${camel}s).omit({
  id: true,
  created_at: true,
  updated_at: true,
})

export const ${pascal}UpdateSchema = ${pascal}InsertSchema.partial()

export const PaginatedResponseSchema = <T extends z.ZodType>(rowSchema: T) =>
  z.object({ data: z.array(rowSchema), total: z.number() })

export const ErrorSchema = z.object({ error: z.string() })
`
}

function generateRepo(pascal: string, camel: string, snake: string): string {
  return `import { eq } from 'drizzle-orm'
import { db as Database } from '../db'
import { DrizzleRepository } from '../core/repository'
import { ${camel}s } from '../db/schema'

export class ${pascal}Repository extends DrizzleRepository<{
  id: string
  name: string
  slug: string
  status: string
  created_at: Date
  updated_at: Date
}> {
  constructor(db: typeof Database) {
    super(db, ${camel}s)
  }
}
`
}

function generateRoutes(pascal: string, camel: string, snake: string, fw: string): string {
  const contractFactory = fw === 'hono'
    ? `defineHonoRouteContract`
    : `defineExpressRouteContract`
  const registerFn = fw === 'hono'
    ? `registerHonoRoutes`
    : `registerExpressRoutes`
  const routerImportLine = fw === 'hono'
    ? `import { Hono } from 'hono'`
    : `import { Router } from 'express'`
  const registerRouter = fw === 'hono'
    ? `registerHonoRoutes(router, contracts)`
    : `registerExpressRoutes(router, contracts)`
  const getDb = fw === 'hono'
    ? `ctx.get('db')`
    : `ctx.res.locals.db`

  return `import { z } from 'zod'
${routerImportLine}
import { ${contractFactory}, ${registerFn} } from '../core/types'
import { ${pascal}Repository } from './${camel}.repository'
import {
  FindOptionsSchema,
  ${pascal}RowSchema,
  ${pascal}InsertSchema,
  ${pascal}UpdateSchema,
  PaginatedResponseSchema,
  ErrorSchema,
} from './${camel}.schema'

const List${pascal}Schema = { query: FindOptionsSchema }
const Create${pascal}Schema = { body: ${pascal}InsertSchema }
const Get${pascal}Schema = { params: z.object({ id: z.string() }) }
const Update${pascal}Schema = { params: z.object({ id: z.string() }), body: ${pascal}UpdateSchema }
const Delete${pascal}Schema = { params: z.object({ id: z.string() }) }

const List${pascal}Route = ${contractFactory}({
  method: 'get',
  path: '/',
  validations: {
    request: List${pascal}Schema,
    response: { 200: PaginatedResponseSchema(${pascal}RowSchema) },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ${getDb}
    const repo = new ${pascal}Repository(dbConn)
    const query = data.query
    const { page, pageSize, ...restQuery } = query
    const result = await repo.find({
      ...restQuery,
      pagination: page ? { page, pageSize } : undefined,
    })
    return { status: 200, body: result }
  },
})

const Create${pascal}Route = ${contractFactory}({
  method: 'post',
  path: '/',
  validations: {
    request: Create${pascal}Schema,
    response: { 201: ${pascal}RowSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ${getDb}
    const repo = new ${pascal}Repository(dbConn)
    const item = await repo.create({ ...data.body, id: crypto.randomUUID() })
    return { status: 201, body: item }
  },
})

const Get${pascal}Route = ${contractFactory}({
  method: 'get',
  path: '/:id',
  validations: {
    request: Get${pascal}Schema,
    response: { 200: ${pascal}RowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ${getDb}
    const repo = new ${pascal}Repository(dbConn)
    const item = await repo.findOne(data.params?.id)
    if (!item) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: item }
  },
})

const Update${pascal}Route = ${contractFactory}({
  method: 'put',
  path: '/:id',
  validations: {
    request: Update${pascal}Schema,
    response: { 200: ${pascal}RowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ${getDb}
    const repo = new ${pascal}Repository(dbConn)
    const item = await repo.update(data.params?.id, data.body)
    if (!item) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: item }
  },
})

const Delete${pascal}Route = ${contractFactory}({
  method: 'delete',
  path: '/:id',
  validations: {
    request: Delete${pascal}Schema,
    response: { 200: ${pascal}RowSchema, 404: ErrorSchema },
  },
  handler: async ({ ctx, data }) => {
    const dbConn = ${getDb}
    const repo = new ${pascal}Repository(dbConn)
    const item = await repo.delete(data.params?.id)
    if (!item) return { status: 404, body: { error: 'Not found' } }
    return { status: 200, body: item }
  },
})

const contracts = [
  List${pascal}Route,
  Create${pascal}Route,
  Get${pascal}Route,
  Update${pascal}Route,
  Delete${pascal}Route,
]

${fw === 'hono' ? `export function create${pascal}Routes(app: Hono) {
  const router = new Hono()
  ${registerRouter}
  app.route('/${snake}s', router)
  return app
}` : `export function create${pascal}Routes(router: Router) {
  ${registerRouter}
  return router
}`}
`
}

function patchAppTs(filePath: string, camel: string, pascal: string, fw: string): string {
  let content = readFileSync(filePath, 'utf-8')

  const importLine = `import { create${pascal}Routes } from './${camel}/${camel}.routes'`
  if (content.includes(importLine)) {
    return content
  }

  const lastImport = content.lastIndexOf('\nimport ')
  const insertPoint = lastImport > -1
    ? content.indexOf('\n', lastImport + 8) + 1
    : 0

  content = content.slice(0, insertPoint) + importLine + '\n' + content.slice(insertPoint)

  if (fw === 'hono') {
    const mountLine = `  create${pascal}Routes(app)`
    if (!content.includes(mountLine)) {
      content = content.replace(
        /(createTenantRoutes\(app\))/,
        `$1\n${mountLine}`
      )
    }
  } else {
    const mountLine = `  create${pascal}Routes(router)`
    if (!content.includes(mountLine)) {
      content = content.replace(
        /(createTenantRoutes\(router\))/,
        `$1\n${mountLine}`
      )
    }
  }

  writeFileSync(filePath, content)
  return content
}
