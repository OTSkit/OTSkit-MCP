// Installs the three packages the way a user gets them, from their packed tarballs into an
// empty folder, and uses them for real: core reads a proof, client stamps, upgrades and verifies
// against the public calendars and block explorers, and the installed `ots-mcp` binary does the
// same over stdio, restart included. Run by hand before publishing; it needs the network and
// sends two digests of random data to the public calendars.
//
//   node scripts/installed-check.mjs <core.tgz> <client.tgz> <mcp.tgz>
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { argv, execPath, exit } from 'node:process'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const step = (text) => console.log(`ok  ${text}`)

if (argv[2] !== '--inside') {
  const [core, client, mcp] = argv.slice(2).map((file) => resolve(file))
  if (!mcp) {
    console.error('usage: node scripts/installed-check.mjs <core.tgz> <client.tgz> <mcp.tgz>')
    exit(2)
  }
  const dir = mkdtempSync(join(tmpdir(), 'otskit-installed-'))
  // The overrides stand in for the registry: until the packages are published, each tarball
  // names the one below it by a path that only exists in its own repository.
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      private: true,
      type: 'module',
      dependencies: { '@otskit/core': `file:${core}`, '@otskit/client': `file:${client}`, '@otskit/mcp': `file:${mcp}` },
      overrides: { '@otskit/core': `file:${core}`, '@otskit/client': `file:${client}` },
    }),
  )
  const run = (command, args) => spawnSync(command, args, { cwd: dir, stdio: 'inherit' }).status
  let status = run('npm', ['install', '--no-audit', '--no-fund'])
  if (status === 0) {
    for (const name of ['record.json', 'record.json.ots']) {
      copyFileSync(join(here, '../tests/fixtures/external-proof', name), join(dir, name))
    }
    copyFileSync(fileURLToPath(import.meta.url), join(dir, 'check.mjs'))
    const listing = JSON.parse(readFileSync(join(here, '../server.json'), 'utf8'))
    const serve = (listing.packages[0].packageArguments ?? []).map((a) => a.value)
    status = run(execPath, ['check.mjs', '--inside', ...serve])
  }
  rmSync(dir, { recursive: true, force: true })
  exit(status ?? 1)
}

// ─── From here on, inside the consumer folder: every import is an installed package ─────────

const { DetachedTimestampFile } = await import('@otskit/core')
const { OpenTimestampsClient } = await import('@otskit/client')
const browser = await import('@otskit/client/browser')

const record = readFileSync('record.json')
const proof = readFileSync('record.json.ots')
const digest = createHash('sha256').update(record).digest()
const BLOCK = 965794

// core
const file = DetachedTimestampFile.deserialize(proof)
assert.deepEqual(Buffer.from(file.fileDigest()), digest)
assert.deepEqual(Buffer.from(file.serializeToBytes()), proof)
assert.equal(file.timestamp.hasBitcoinAttestation(), true)
step('core reads the proof, finds the digest of the document and writes the same bytes back')

// client
assert.equal(typeof browser.OpenTimestampsBrowserClient, 'function')
const client = new OpenTimestampsClient()
const verdict = await client.verify(proof, digest)
assert.equal(verdict.status, 'verified', JSON.stringify(verdict))
assert.equal(verdict.blockHeight, BLOCK)
step(`client verifies the proof against the public explorers: block ${verdict.blockHeight}`)

const altered = Buffer.from(record)
altered[0] ^= 1
const other = await client.verify(proof, createHash('sha256').update(altered).digest())
assert.equal(other.status, 'invalid', JSON.stringify(other))
step('client says invalid for a document with one bit changed')

const fresh = randomBytes(32)
const stamped = await client.stamp(fresh)
assert.deepEqual(Buffer.from(DetachedTimestampFile.deserialize(stamped).fileDigest()), fresh)
const upgraded = await client.upgrade(stamped)
assert.equal(upgraded.complete, false)
const waiting = await client.verify(upgraded.proof, fresh)
assert.equal(waiting.status, 'pending', JSON.stringify(waiting))
step('client stamps a new digest on the public calendars; upgrade and verify say pending')

// mcp
const { version } = JSON.parse(readFileSync('node_modules/@otskit/mcp/package.json', 'utf8'))
const dataDir = mkdtempSync(join(tmpdir(), 'otskit-mcp-data-'))

/** Starts the installed binary and talks to it; any stdout line that is not protocol fails. */
function start() {
  const proc = spawn(join('node_modules', '.bin', 'ots-mcp'), argv.slice(3), {
    env: { ...process.env, OTS_MCP_DATA_DIR: dataDir },
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const waiters = new Map()
  let buffer = ''
  let nextId = 1
  proc.stdout.on('data', (chunk) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      const message = JSON.parse(line) // throws on anything that is not a protocol message
      assert.equal(message.jsonrpc, '2.0')
      waiters.get(message.id)?.(message)
      waiters.delete(message.id)
    }
  })
  const request = (method, params) =>
    new Promise((done, fail) => {
      const id = nextId++
      const timer = setTimeout(() => fail(new Error(`no answer to ${method}`)), 120_000)
      waiters.set(id, (message) => (clearTimeout(timer), done(message)))
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
  const call = async (name, args) => {
    const answer = await request('tools/call', { name, arguments: args })
    return JSON.parse(answer.result.content[0].text)
  }
  const stop = () => new Promise((done) => (proc.once('exit', done), proc.stdin.end(), proc.kill()))
  return { request, call, stop, notify: (method) => proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n') }
}

async function connect() {
  const server = start()
  const hello = await server.request('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'installed-check', version: '1' },
  })
  assert.deepEqual(hello.result.serverInfo, { name: 'ots-mcp', version })
  server.notify('notifications/initialized')
  return server
}

let server = await connect()
const tools = await server.request('tools/list', {})
assert.equal(tools.result.tools.length, 9)
step(`the installed ots-mcp ${version} starts as server.json says and lists its 9 tools`)

const confirmed = await server.call('verify_external_proof', { file_path: resolve('record.json'), proof_path: resolve('record.json.ots') })
assert.equal(confirmed.status, 'confirmed', JSON.stringify(confirmed))
assert.equal(confirmed.bitcoin_block, BLOCK)
writeFileSync('altered.json', altered)
const refused = await server.call('verify_external_proof', { file_path: resolve('altered.json'), proof_path: resolve('record.json.ots') })
assert.equal(refused.status, 'invalid', JSON.stringify(refused))
step(`ots-mcp confirms the document in block ${confirmed.bitcoin_block} and says invalid for the altered one`)

writeFileSync('fresh.bin', randomBytes(64))
const stampedFile = await server.call('stamp_file', { path: resolve('fresh.bin') })
assert.equal(stampedFile.status, 'pending', JSON.stringify(stampedFile))
await server.stop()

server = await connect()
const pending = await server.call('list_pending', { limit: 10, offset: 0 })
assert.equal(pending.total, 1, JSON.stringify(pending))
assert.equal(pending.items[0].id, stampedFile.id)
const later = await server.call('upgrade_timestamp', { id: stampedFile.id })
assert.equal(later.status, 'pending', JSON.stringify(later))
const checked = await server.call('verify_timestamp', { id: stampedFile.id })
assert.equal(checked.status, 'pending', JSON.stringify(checked))
await server.stop()
rmSync(dataDir, { recursive: true, force: true })
step('ots-mcp stamps a file, and after a restart still lists it, upgrades it and verifies it as pending')

console.log('\nThe three installed packages work together.')
