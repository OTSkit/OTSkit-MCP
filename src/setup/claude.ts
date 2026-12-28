import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

function getConfigPath(): string {
  if (process.platform === 'win32') {
    return join(process.env.APPDATA ?? '', 'Claude', 'claude_desktop_config.json')
  } else if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
  } else {
    return join(homedir(), '.config', 'Claude', 'claude_desktop_config.json')
  }
}

export function setupClaude(): void {
  const configPath = getConfigPath()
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
  process.stdout.write(`OTSkit MCP configured for Claude Desktop\n`)
  process.stdout.write(`  Config: ${configPath}\n`)
  process.stdout.write(`  Restart Claude Desktop to apply the changes.\n`)
}
