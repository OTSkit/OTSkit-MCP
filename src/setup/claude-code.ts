import { join } from 'node:path'
import { homedir } from 'node:os'
import { addToJsonConfig } from './json-config.js'

function getConfigPath(): string {
  return join(homedir(), '.claude.json')
}

export function setupClaudeCode(): void {
  addToJsonConfig(getConfigPath(), 'Claude Code CLI', 'Claude Code')
}
