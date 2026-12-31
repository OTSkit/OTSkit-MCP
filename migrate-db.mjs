/**
 * One-off migration: converts the DB from WAL mode (better-sqlite3) to DELETE mode,
 * which node-sqlite3-wasm can read.
 *
 * Usage: node migrate-db.mjs
 *
 * What it does:
 * 1. Uses Python to checkpoint the WAL and export the data
 * 2. Creates a clean new DB with node-sqlite3-wasm
 * 3. Imports all the data
 * 4. Leaves the new DB next to the original one, to be swapped in by hand
 */
import { execSync } from 'child_process'
import { createRequire } from 'module'
import { existsSync, renameSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'

const _require = createRequire(import.meta.url)
const { Database } = _require('node-sqlite3-wasm')

const dbPath = path.join(os.homedir(), '.ots-mcp', 'db.sqlite')
const backupPath = dbPath + '.bak-before-migration'
const tmpDump = path.join(os.tmpdir(), 'ots-mcp-dump.json')

if (!existsSync(dbPath)) {
  console.log('No database at', dbPath, '— nothing to migrate.')
  process.exit(0)
}

// ─── Step 1: dump the data with Python ─────────────────────────────────────────
console.log('Step 1: exporting the data with Python...')

const pythonScript = `import sqlite3, json, sys
conn = sqlite3.connect(sys.argv[1])
conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
conn.row_factory = sqlite3.Row
stamps = [dict(r) for r in conn.execute("SELECT * FROM stamps")]
ops = [dict(r) for r in conn.execute("SELECT * FROM operations_log")]
with open(sys.argv[2], 'w') as f:
    json.dump({"stamps": stamps, "operations_log": ops}, f)
conn.close()
print(f"Exported {len(stamps)} stamps, {len(ops)} operations_log")
`

const pyScriptPath = path.join(os.tmpdir(), 'ots-mcp-export.py')
;(await import('fs')).default.writeFileSync(pyScriptPath, pythonScript)

try {
  const py = process.platform === 'win32' ? 'py' : 'python3'
  execSync(`${py} "${pyScriptPath}" "${dbPath}" "${tmpDump}"`, { stdio: 'inherit' })
} catch (e) {
  console.error('The Python export failed:', e.message)
  process.exit(1)
}

const { stamps, operations_log } = JSON.parse(
  (await import('fs')).default.readFileSync(tmpDump, 'utf8')
)
console.log(`  → ${stamps.length} stamps, ${operations_log.length} operations`)

// ─── Step 2: create the new DB with node-sqlite3-wasm (a separate file) ─────────
console.log('Step 2: creating the new DB with node-sqlite3-wasm...')
const newDbPath = dbPath.replace('.sqlite', '.sqlite-new')
if (existsSync(newDbPath)) rmSync(newDbPath, { force: true })
const db = new Database(newDbPath)

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE stamps (
    id              TEXT PRIMARY KEY,
    hash            TEXT NOT NULL,
    status          TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    confirmed_at    TEXT,
    bitcoin_block   INTEGER,
    bitcoin_time    TEXT,
    proof_path      TEXT,
    archive_path    TEXT,
    last_attempt_at TEXT,
    attempt_count   INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    next_retry_at   TEXT,
    metadata        TEXT
  );
  CREATE INDEX idx_stamps_hash   ON stamps(hash);
  CREATE INDEX idx_stamps_status ON stamps(status);

  CREATE TABLE operations_log (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    stamp_id         TEXT NOT NULL REFERENCES stamps(id),
    action           TEXT NOT NULL,
    result           TEXT NOT NULL,
    error_msg        TEXT,
    calendar_uri     TEXT,
    response_time_ms INTEGER,
    created_at       TEXT NOT NULL
  );
  CREATE INDEX idx_oplog_stamp_id ON operations_log(stamp_id);
  CREATE INDEX idx_oplog_created  ON operations_log(created_at);

  PRAGMA user_version = 1;
`)

// ─── Step 4: import the data ───────────────────────────────────────────────────
console.log('Step 4: importing the data...')

db.exec('BEGIN')
for (const s of stamps) {
  db.run(
    `INSERT INTO stamps VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [s.id, s.hash, s.status, s.created_at, s.confirmed_at ?? null,
     s.bitcoin_block ?? null, s.bitcoin_time ?? null, s.proof_path ?? null,
     s.archive_path ?? null, s.last_attempt_at ?? null,
     s.attempt_count ?? 0, s.last_error ?? null,
     s.next_retry_at ?? null, s.metadata ?? null]
  )
}
for (const o of operations_log) {
  db.run(
    `INSERT INTO operations_log (id,stamp_id,action,result,error_msg,calendar_uri,response_time_ms,created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [o.id, o.stamp_id, o.action, o.result, o.error_msg ?? null,
     o.calendar_uri ?? null, o.response_time_ms ?? null, o.created_at]
  )
}
db.exec('COMMIT')

// ─── Check ─────────────────────────────────────────────────────────────
const total = db.get('SELECT COUNT(*) as n FROM stamps')
const byStatus = db.all('SELECT status, COUNT(*) as n FROM stamps GROUP BY status')
db.close()

console.log('\n=== Migration complete ===')
console.log('Stamps migrated:', total.n)
for (const row of byStatus) console.log(' ', row.status, '→', row.n)
console.log('\nNew DB ready at:', newDbPath)
console.log('\nLAST STEP (by hand):')
console.log('  1. Stop the MCP server (close Claude if it is open)')
console.log('  2. Run:')
console.log(`     ren "${dbPath}" "${path.basename(backupPath)}"`)
console.log(`     ren "${newDbPath}" "${path.basename(dbPath)}"`)
console.log('  3. Start the server again')
rmSync(tmpDump, { force: true })
