import { createRequire } from 'module'
import os from 'os'

const _require = createRequire(import.meta.url)
const { Database } = _require('node-sqlite3-wasm')

const db = new Database(os.homedir() + '/.ots-mcp/db.sqlite', { readOnly: true })
const rows = db.all(`
  SELECT id, hash, status, created_at, attempt_count, last_attempt_at, last_error, next_retry_at
  FROM stamps WHERE status != 'confirmed'
  ORDER BY created_at ASC
`)

console.log(`Total not confirmed: ${rows.length}`)
for (const r of rows) {
  const age = Math.round((Date.now() - new Date(r.created_at).getTime()) / 3600000)
  console.log(`\n[${r.status}] ${r.id.slice(0,8)} — ${age}h old`)
  console.log(`  attempts: ${r.attempt_count} | last: ${r.last_attempt_at ?? 'never'}`)
  if (r.last_error) console.log(`  ERROR: ${r.last_error}`)
  console.log(`  next retry: ${r.next_retry_at ?? 'not scheduled'}`)
}

db.close()
