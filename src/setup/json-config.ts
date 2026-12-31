import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Adds the server to the `mcpServers` of a JSON config file, keeping a backup of the file it
 * changes. `label` names the client in the result and `app` what to restart.
 */
export function addToJsonConfig(configPath: string, label: string, app: string): void {
  const configDir = join(configPath, '..')

  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true })
  }

  let config: Record<string, unknown> = {}

  if (existsSync(configPath)) {
    try {
      config = JSON.parse(readFileSync(configPath, 'utf8'))
    } catch {
      process.stderr.write(`  Warning: the existing config could not be parsed; a new one will be written.\n`)
    }

    const existing = (config.mcpServers ?? {}) as Record<string, unknown>
    if ('otskit' in existing) {
      process.stdout.write(`  ots-mcp is already configured in ${configPath}\n`)
      process.stdout.write(`  Nothing was changed.\n`)
      return
    }

    const backupPath = configPath + '.bak'
    copyFileSync(configPath, backupPath)
    process.stdout.write(`  Backup saved to ${backupPath}\n`)
  }

  const mcpServers = (config.mcpServers ?? {}) as Record<string, unknown>
  mcpServers['otskit'] = { command: 'npx', args: ['-y', '@otskit/mcp', 'serve'] }
  config.mcpServers = mcpServers

  writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8')
  process.stdout.write(`OTSkit MCP configured for ${label}\n`)
  process.stdout.write(`  Config: ${configPath}\n`)
  process.stdout.write(`  Restart ${app} to apply the changes.\n`)
}
