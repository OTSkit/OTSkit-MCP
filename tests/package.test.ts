import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

describe('package — publishing', () => {
  /** Exit code of the check for a package.json with that client dependency and core override. */
  const publishable = (client: string, core?: string): number | null => {
    const dir = mkdtempSync(join(tmpdir(), 'ots-mcp-pkg-'))
    const file = join(dir, 'package.json')
    writeFileSync(file, JSON.stringify({
      dependencies: { '@otskit/client': client },
      pnpm: { overrides: core === undefined ? {} : { '@otskit/core': core } },
    }))
    try {
      return spawnSync(process.execPath, ['scripts/publishable.mjs', file]).status
    } finally {
      rmSync(dir, { recursive: true })
    }
  }

  it('is published when @otskit/client is a version range of the registry', () => {
    expect(publishable('^2.0.0')).toBe(0)
  })

  it.each([
    ['file:otskit-client-0.7.2.tgz', undefined],
    ['link:../OTSkit-client', undefined],
    ['*', undefined],
    ['^2.0.0', 'file:otskit-core-0.2.0.tgz'],
  ])('is not published while the client is %j and the core override %j', (client, core) => {
    expect(publishable(client, core)).toBe(1)
  })

  it('runs that check before every publish', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
    expect(scripts.prepublishOnly).toBe('node scripts/publishable.mjs')
  })

  it('has the same name in both files, under the namespace the workflow may publish to', () => {
    const { mcpName } = JSON.parse(readFileSync('package.json', 'utf8')) as { mcpName: string }
    const { name } = JSON.parse(readFileSync('server.json', 'utf8')) as { name: string }
    expect(mcpName).toBe(name)
    expect(name).toMatch(/^io\.github\.OTSkit\//)
  })

  it('asks for the Node that @otskit/client asks for', () => {
    const own = JSON.parse(readFileSync('package.json', 'utf8')) as { engines: { node: string } }
    const client = JSON.parse(readFileSync('node_modules/@otskit/client/package.json', 'utf8')) as { engines: { node: string } }
    expect(own.engines.node).toBe(client.engines.node)
  })
})
