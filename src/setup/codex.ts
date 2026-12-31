import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const BLOCK = `
[mcp_servers.ots-mcp]
command = "npx"
args = ["-y", "@otskit/mcp", "serve"]
`

export function setupCodex(): void {
  const configPath = join(homedir(), '.codex', 'config.toml')
  const configDir = join(configPath, '..')

  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true })
  }

  let content = ''

  if (existsSync(configPath)) {
    content = readFileSync(configPath, 'utf8')

    if (content.includes('[mcp_servers.ots-mcp]')) {
      process.stdout.write(`  ots-mcp is already configured in ${configPath}\n`)
      process.stdout.write(`  Nothing was changed.\n`)
      return
    }

    const backupPath = configPath + '.bak'
    copyFileSync(configPath, backupPath)
    process.stdout.write(`  Backup saved to ${backupPath}\n`)
  }

  writeFileSync(configPath, content.trimEnd() + '\n' + BLOCK, 'utf8')
  process.stdout.write(`OTSkit MCP configured for Codex\n`)
  process.stdout.write(`  Config: ${configPath}\n`)
  process.stdout.write(`  Restart Codex to apply the changes.\n`)
}
