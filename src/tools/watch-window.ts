import { exec, execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { normalizeWatchInterval } from './watch.js'

// On macOS the first use asks the person for permission to control Terminal: time to answer it.
const OPEN_TIMEOUT_MS = 30_000

const TERMINAL_SCRIPT = [
  'on run argv',
  'tell application "Terminal"',
  'activate',
  'do script (item 1 of argv)',
  'end tell',
  'end run',
].flatMap(line => ['-e', line])

const shQuote = (word: string): string => `'${word.replaceAll("'", String.raw`'\''`)}'`
const psQuote = (word: string): string => `'${word.replaceAll("'", "''")}'`

/** Resolves once the window is open. The window runs this same server file: `ots-mcp` need not be installed. */
async function openWindow(minutes: number): Promise<void> {
  const program = [process.execPath, process.argv[1]]
  if (process.platform === 'win32') {
    const command = `& ${program.map(psQuote).join(' ')} watch ${minutes}`
    await promisify(exec)(`start powershell.exe -NoExit -Command "${command}"`, { shell: 'cmd', timeout: OPEN_TIMEOUT_MS })
  } else if (process.platform === 'darwin') {
    // Terminal does not inherit the environment of the server, so its data directory is passed on.
    const dataDir = process.env.OTS_MCP_DATA_DIR
    const env = dataDir ? ['env', shQuote(`OTS_MCP_DATA_DIR=${resolve(dataDir)}`)] : []
    const command = [...env, ...program.map(shQuote), 'watch', minutes].join(' ')
    await promisify(execFile)('osascript', [...TERMINAL_SCRIPT, command], { timeout: OPEN_TIMEOUT_MS })
  } else {
    throw new Error('no common way to open a terminal window on this system')
  }
}

export async function openWatchWindow(
  intervalMinutes?: number
): Promise<{ opened: true; interval_minutes: number } | { error: 'window_not_opened'; details: string }> {
  const minutes = normalizeWatchInterval(intervalMinutes)
  try {
    await openWindow(minutes)
    return { opened: true, interval_minutes: minutes }
  } catch {
    return {
      error: 'window_not_opened',
      details: `No terminal window could be opened. Run this in one: npx -y @otskit/mcp watch ${minutes}`,
    }
  }
}
