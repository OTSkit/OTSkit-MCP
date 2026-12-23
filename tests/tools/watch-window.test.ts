import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'

// Factory must not reference external const/let variables (vi.mock is hoisted).
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return { ...actual, exec: vi.fn(), execFile: vi.fn() }
})

import { exec, execFile } from 'node:child_process'
import { openWatchWindow } from '../../src/tools/watch-window.js'

const platform = process.platform
const script = process.argv[1]
const setPlatform = (value: string) => Object.defineProperty(process, 'platform', { configurable: true, value })
/** Both functions take their callback last; it is called later, as the real ones do. */
const answer = (error: Error | null) => (...args: any[]) => { setImmediate(() => args.at(-1)(error, '', '')); return {} as any }

beforeEach(() => {
  process.argv[1] = "/it's here/index.js"
  vi.mocked(exec).mockImplementation(answer(null))
  vi.mocked(execFile).mockImplementation(answer(null))
})

afterEach(() => {
  setPlatform(platform)
  process.argv[1] = script
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

const NOT_OPENED = {
  error: 'window_not_opened',
  details: 'No terminal window could be opened. Run this in one: npx -y @otskit/mcp watch 30',
}

describe.each(['darwin', 'win32'])('openWatchWindow on %s', (system) => {
  beforeEach(() => setPlatform(system))

  it.each([[undefined, 30], [5, 15], [60, 60]])('an interval of %s opens a window every %i minutes', async (asked, minutes) => {
    expect(await openWatchWindow(asked)).toEqual({ opened: true, interval_minutes: minutes })
    const [call] = [...vi.mocked(exec).mock.calls, ...vi.mocked(execFile).mock.calls]
    expect(JSON.stringify(call)).toContain(`watch ${minutes}`)
  })

  it('a window that does not open is an error with the command to run, never opened: true', async () => {
    vi.mocked(exec).mockImplementation(answer(new Error('spawn cmd ENOENT')))
    vi.mocked(execFile).mockImplementation(answer(new Error('not allowed')))
    expect(await openWatchWindow()).toEqual(NOT_OPENED)
  })
})

describe('openWatchWindow — what the window runs', () => {
  it('on macOS, this same file with the data directory of the server, quoted for the shell', async () => {
    setPlatform('darwin')
    vi.stubEnv('OTS_MCP_DATA_DIR', '/my data/$x')
    await openWatchWindow()
    const [program, args] = vi.mocked(execFile).mock.calls[0]
    expect(program).toBe('osascript')
    expect((args as string[]).at(-1)).toMatch(/^env 'OTS_MCP_DATA_DIR=.*data.\$x' '.+' '\/it'\\''s here\/index\.js' watch 30$/)
  })

  it.skipIf(platform === 'win32')('a shell reads those words back as they were', async () => {
    setPlatform('darwin')
    vi.stubEnv('OTS_MCP_DATA_DIR', '/my data/$x')
    await openWatchWindow()
    const command = (vi.mocked(execFile).mock.calls[0][1] as string[]).at(-1)
    const words = execFileSync('sh', ['-c', `printf '%s\\n' ${command}`], { encoding: 'utf8' }).trimEnd().split('\n')
    expect(words).toEqual(['env', 'OTS_MCP_DATA_DIR=/my data/$x', process.execPath, "/it's here/index.js", 'watch', '30'])
  })

  it('on Windows, this same file in PowerShell, quoted for it', async () => {
    setPlatform('win32')
    await openWatchWindow()
    expect(exec).toHaveBeenCalledWith(
      `start powershell.exe -NoExit -Command "& '${process.execPath}' '/it''s here/index.js' watch 30"`,
      expect.objectContaining({ shell: 'cmd' }),
      expect.any(Function),
    )
  })

  it('on Linux nothing is launched: the answer is the command to run', async () => {
    setPlatform('linux')
    expect(await openWatchWindow()).toEqual(NOT_OPENED)
    expect(exec).not.toHaveBeenCalled()
    expect(execFile).not.toHaveBeenCalled()
  })
})
