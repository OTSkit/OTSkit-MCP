/**
 * E2E tests: start the real MCP server as a subprocess and talk to it over stdio
 * with the JSON-RPC protocol of MCP.
 *
 * Covers what a registry does when it inspects the server: real tools/list and
 * tools/call, with SQLite initialised from node-sqlite3-wasm.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync, spawn } from 'child_process'
import type { ChildProcess } from 'child_process'
import { mkdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { randomUUID } from 'crypto'

// ─── MCP stdio client ────────────────────────────────────────────────────────

class McpClient {
  private buf = ''
  private pending = new Map<number, (r: unknown) => void>()
  private nextId = 1
  readonly noise: string[] = []

  constructor(private proc: ChildProcess) {
    proc.stdout!.on('data', (chunk: Buffer) => {
      this.buf += chunk.toString()
      const lines = this.buf.split('\n')
      this.buf = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        try {
          const msg = JSON.parse(line) as { id?: number; result?: unknown; error?: unknown }
          if (msg.id !== undefined && this.pending.has(msg.id)) {
            this.pending.get(msg.id)!(msg)
            this.pending.delete(msg.id)
          }
        } catch {
          // stdout belongs to the protocol: anything else there breaks a real client.
          this.noise.push(line)
        }
      }
    })
  }

  request(method: string, params?: unknown): Promise<{ result?: unknown; error?: unknown }> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 8000)
      this.pending.set(id, (msg) => { clearTimeout(timer); resolve(msg as any) })
      this.proc.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
  }

  notify(method: string, params?: unknown): void {
    this.proc.stdin!.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  }
}

// ─── Setup ───────────────────────────────────────────────────────────────────

const DATA_DIR = join(tmpdir(), `ots-e2e-${randomUUID()}`)
let proc: ChildProcess
let client: McpClient

beforeAll(async () => {
  mkdirSync(DATA_DIR, { recursive: true })

  // Started the way a registry client starts it: with the arguments server.json declares.
  const listing = JSON.parse(readFileSync('server.json', 'utf8')) as {
    packages: { packageArguments?: { type: string; value: string }[] }[]
  }
  const args = (listing.packages[0].packageArguments ?? []).map(a => a.value)
  proc = spawn('node', [join(process.cwd(), 'dist/index.js'), ...args], {
    env: { ...process.env, OTS_MCP_DATA_DIR: DATA_DIR },
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  proc.stderr!.on('data', () => { /* the stderr of the server is not shown in tests */ })

  client = new McpClient(proc)

  // handshake MCP
  const init = await client.request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'e2e-test', version: '1.0' },
  })
  expect((init as any).result?.serverInfo?.name).toBe('ots-mcp')
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  expect((init as any).result?.serverInfo?.version).toBe(version)
  client.notify('notifications/initialized')
}, 15000)

afterAll(() => {
  proc?.stdin?.end()
  proc?.kill()
  try { rmSync(DATA_DIR, { recursive: true, force: true }) } catch { /* */ }
})

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('MCP server — E2E', () => {

  afterAll(() => {
    expect(client.noise).toEqual([])
  })

  it('tools/list returns the 9 expected tools', async () => {
    const res = await client.request('tools/list', {})
    const tools = ((res as any).result?.tools ?? []) as { name: string }[]
    const names = tools.map(t => t.name).sort()

    expect(names).toContain('create_timestamp')
    expect(names).toContain('upgrade_timestamp')
    expect(names).toContain('verify_timestamp')
    expect(names).toContain('verify_external_proof')
    expect(names).toContain('inspect_timestamp')
    expect(names).toContain('list_pending')
    expect(names).toContain('stamp_file')
    expect(names).toContain('hash_file')
    expect(names).toContain('watch')
    expect(names).toHaveLength(9)
  }, 10000)

  it('list_pending on an empty DB returns items:[] total:0', async () => {
    const res = await client.request('tools/call', {
      name: 'list_pending',
      arguments: { limit: 10, offset: 0 },
    })
    const text = ((res as any).result?.content?.[0]?.text ?? '') as string
    const body = JSON.parse(text)
    expect(body.items).toHaveLength(0)
    expect(body.total).toBe(0)
  }, 10000)

  it('inspect_timestamp with an unknown id returns the error not_found', async () => {
    const res = await client.request('tools/call', {
      name: 'inspect_timestamp',
      arguments: { id: 'no-existe-este-id' },
    })
    const text = ((res as any).result?.content?.[0]?.text ?? '') as string
    const body = JSON.parse(text)
    expect(body.error).toBe('not_found')
  }, 10000)

  it('create_timestamp rejects an invalid hash without calling the network', async () => {
    const res = await client.request('tools/call', {
      name: 'create_timestamp',
      arguments: { hash: 'not-a-valid-hash' },
    })
    const text = ((res as any).result?.content?.[0]?.text ?? '') as string
    const body = JSON.parse(text)
    expect(body.error).toBe('invalid_hash')
  }, 10000)

  it('an unknown tool returns a protocol error and the server keeps answering', async () => {
    const res = await client.request('tools/call', {
      name: 'herramienta_que_no_existe',
      arguments: {},
    })
    expect(res).not.toHaveProperty('result')
    expect((res as any).error).toMatchObject({
      code: -32602,
      message: expect.stringContaining('herramienta_que_no_existe'),
      data: { error: 'unknown_tool', tool: 'herramienta_que_no_existe' },
    })
    const after = await client.request('tools/list', {})
    expect((after as any).result?.tools).toHaveLength(9)
  }, 10000)

})

// Writes a task in the system, so only where the machine is thrown away afterwards.
describe.runIf(process.platform === 'win32' && process.env.CI)('scheduler — the Task Scheduler of Windows', () => {
  const scheduler = (action: string) =>
    execFileSync('node', [join(process.cwd(), 'dist/index.js'), 'scheduler', action], { encoding: 'utf8' })

  afterAll(() => { scheduler('remove') })

  it('accepts the task, and the task runs to its end without an error', async () => {
    scheduler('install')
    execFileSync('schtasks', ['/run', '/tn', 'ots-mcp-check-pending'])
    const info = () => execFileSync('powershell.exe', ['-NoProfile', '-Command',
      '$i = Get-ScheduledTask ots-mcp-check-pending | Get-ScheduledTaskInfo; "$($i.LastTaskResult)"'], { encoding: 'utf8' }).trim()
    // 267009: still running; 267011: it has not run yet.
    await expect.poll(info, { timeout: 60_000, interval: 1000 }).toBe('0')
  }, 90_000)
})
