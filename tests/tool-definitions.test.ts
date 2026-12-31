import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { TOOL_DEFINITIONS } from '../src/tool-definitions.js'

const toolNames = ['create_timestamp', 'upgrade_timestamp', 'verify_timestamp', 'verify_external_proof', 'list_pending', 'inspect_timestamp', 'watch']

describe('tool definitions', () => {
  it('exposes all expected tools', () => {
    const names = TOOL_DEFINITIONS.map(t => t.name)
    for (const name of toolNames) {
      expect(names).toContain(name)
    }
  })

  it('inspect_timestamp is read-only, idempotent, closed-world', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'inspect_timestamp')!
    expect(t.annotations?.readOnlyHint).toBe(true)
    expect(t.annotations?.idempotentHint).toBe(true)
    expect(t.annotations?.openWorldHint).toBe(false)
  })

  // It writes the verdict in the record of the stamp and a line in the operations log.
  it('verify_timestamp is not read-only, idempotent, open-world, and says what it records', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'verify_timestamp')!
    expect(t.annotations?.readOnlyHint).toBe(false)
    expect(t.annotations?.destructiveHint).toBe(false)
    expect(t.annotations?.idempotentHint).toBe(true)
    expect(t.annotations?.openWorldHint).toBe(true)
    expect(t.description).toContain('Records the verdict in the stamp record')
  })

  it('no tool declared read-only writes to the database', () => {
    const readOnly = TOOL_DEFINITIONS.filter(t => t.annotations?.readOnlyHint)
    expect(readOnly.length).toBeGreaterThan(0)
    for (const t of readOnly) {
      const source = readFileSync(new URL(`../src/tools/${t.name.replaceAll('_', '-')}.ts`, import.meta.url), 'utf8')
      expect(source, t.name).not.toMatch(/insertStamp|updateStampStatus|logOperation|\.(run|exec)\(/)
    }
  })

  it('verify_external_proof is read-only, idempotent, open-world', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'verify_external_proof')!
    expect(t.annotations?.readOnlyHint).toBe(true)
    expect(t.annotations?.idempotentHint).toBe(true)
    expect(t.annotations?.openWorldHint).toBe(true)
  })

  it('verify_external_proof says that with no list of directories any file is accepted', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'verify_external_proof')!
    expect(t.description).toContain('without a list, any file the server can read is accepted')
  })

  it('upgrade_timestamp is not read-only, idempotent, open-world', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'upgrade_timestamp')!
    expect(t.annotations?.readOnlyHint).toBe(false)
    expect(t.annotations?.idempotentHint).toBe(true)
    expect(t.annotations?.openWorldHint).toBe(true)
  })

  it('create_timestamp is not read-only, not idempotent, open-world', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'create_timestamp')!
    expect(t.annotations?.readOnlyHint).toBe(false)
    expect(t.annotations?.idempotentHint).toBe(false)
    expect(t.annotations?.openWorldHint).toBe(true)
  })

  it('list_pending is read-only, idempotent, closed-world', () => {
    const t = TOOL_DEFINITIONS.find(t => t.name === 'list_pending')!
    expect(t.annotations?.readOnlyHint).toBe(true)
    expect(t.annotations?.idempotentHint).toBe(true)
    expect(t.annotations?.openWorldHint).toBe(false)
  })
})
