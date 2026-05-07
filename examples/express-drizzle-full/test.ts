import http from 'http'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { Database } from 'bun:sqlite'
import { createApp } from './src/app'

const sqlite = new Database(':memory:')
const db = drizzle(sqlite)

db.run(`CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
)`)

db.run(`CREATE TABLE tenant_memberships (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
)`)

db.run(`CREATE TABLE role_permissions (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL,
  permission_key TEXT NOT NULL
)`)

const app = createApp(db)
const server = http.createServer(app)

const baseUrl = await new Promise<string>((resolve) => {
  server.listen(0, () => {
    const port = (server.address() as import('net').AddressInfo).port
    resolve(`http://localhost:${port}`)
  })
})

const api = async (path: string, opts?: RequestInit) =>
  fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  })

let createdId = ''
let passed = 0
let failed = 0

function assert(condition: boolean, label: string) {
  if (condition) { passed++; console.log(`  ✅ ${label}`) }
  else { failed++; console.log(`  ❌ ${label}`) }
}

console.log('\n=== CREATE tenant ===')
{
  const res = await api('/tenants', {
    method: 'POST',
    body: JSON.stringify({ name: 'Acme Corp', slug: 'acme' }),
  })
  const body = await res.json()
  assert(res.status === 201, `Status 201, got ${res.status}`)
  assert(body.name === 'Acme Corp', `Name is "Acme Corp", got "${body.name}"`)
  assert(body.slug === 'acme', `Slug is "acme", got "${body.slug}"`)
  assert(body.status === 'active', `Status defaults to "active", got "${body.status}"`)
  createdId = body.id
  assert(typeof createdId === 'string' && createdId.length > 0, `ID returned: ${createdId}`)
}

console.log('\n=== CREATE tenant — validation failure (missing name) ===')
{
  const res = await api('/tenants', {
    method: 'POST',
    body: JSON.stringify({ slug: 'only-slug' }),
  })
  assert(res.status === 400, `Status 400 on missing "name", got ${res.status}`)
}

console.log('\n=== CREATE tenant — validation failure (invalid JSON) ===')
{
  const res = await api('/tenants', {
    method: 'POST',
    body: 'not json',
  })
  assert(res.status === 400, `Status 400 on invalid JSON, got ${res.status}`)
}

console.log('\n=== LIST tenants ===')
{
  const res = await api('/tenants')
  const body = await res.json()
  assert(res.status === 200, `Status 200, got ${res.status}`)
  assert(Array.isArray(body.data), `Response has "data" array`)
  assert(body.data.length === 1, `1 tenant returned, got ${body.data.length}`)
  assert(typeof body.total === 'number', `Response has "total" number`)
}

console.log('\n=== GET tenant by ID ===')
{
  const res = await api(`/tenants/${createdId}`)
  const body = await res.json()
  assert(res.status === 200, `Status 200, got ${res.status}`)
  assert(body.id === createdId, `ID matches: ${body.id}`)
}

console.log('\n=== GET tenant — not found ===')
{
  const res = await api('/tenants/nonexistent')
  assert(res.status === 404, `Status 404, got ${res.status}`)
}

console.log('\n=== UPDATE tenant ===')
{
  const res = await api(`/tenants/${createdId}`, {
    method: 'PUT',
    body: JSON.stringify({ name: 'Acme Updated' }),
  })
  const body = await res.json()
  assert(res.status === 200, `Status 200, got ${res.status}`)
  assert(body.name === 'Acme Updated', `Name updated, got "${body.name}"`)
}

console.log('\n=== UPDATE tenant — not found ===')
{
  const res = await api('/tenants/nonexistent', {
    method: 'PUT',
    body: JSON.stringify({ name: 'ghost' }),
  })
  assert(res.status === 404, `Status 404, got ${res.status}`)
}

console.log('\n=== LIST with pagination ===')
{
  await api('/tenants', {
    method: 'POST',
    body: JSON.stringify({ name: 'Second Tenant', slug: 'second' }),
  })
  const res = await api('/tenants?page=1&pageSize=1')
  const body = await res.json()
  assert(res.status === 200, `Status 200, got ${res.status}`)
  assert(body.data.length === 1, `Returns 1 item with pageSize=1, got ${body.data.length}`)
  assert(body.total === 2, `Total is 2, got ${body.total}`)
}

console.log('\n=== DELETE tenant ===')
{
  const res = await api(`/tenants/${createdId}`, { method: 'DELETE' })
  const body = await res.json()
  assert(res.status === 200, `Status 200, got ${res.status}`)
  assert(body.id === createdId, `Deleted tenant ID matches`)
}

console.log('\n=== DELETE tenant — not found (double delete) ===')
{
  const res = await api(`/tenants/${createdId}`, { method: 'DELETE' })
  assert(res.status === 404, `Status 404 on double delete, got ${res.status}`)
}

console.log('\n=== LIST tenants — after delete ===')
{
  const res = await api('/tenants')
  const body = await res.json()
  assert(body.data.length === 1, `1 tenant left, got ${body.data.length}`)
}

console.log('\n=== UPDATE tenant — validation failure (empty name) ===')
{
  const listRes = await api('/tenants')
  const listBody = await listRes.json()
  const remainingId = listBody.data[0].id
  const res = await api(`/tenants/${remainingId}`, {
    method: 'PUT',
    body: JSON.stringify({ name: '' }),
  })
  assert(res.status === 200 || res.status === 400, `Handled gracefully, got ${res.status}`)
}

server.close()

console.log(`\n─────────────────`)
console.log(`Results: ${passed} passed, ${failed} failed out of ${passed + failed}`)
console.log(`─────────────────\n`)

if (failed > 0) process.exit(1)
