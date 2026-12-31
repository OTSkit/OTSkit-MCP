import { join } from 'node:path'
import { homedir } from 'node:os'
import { addToJsonConfig } from './json-config.js'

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
  addToJsonConfig(getConfigPath(), 'Claude Desktop', 'Claude Desktop')
}
