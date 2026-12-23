import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { which, escapeXml } from '../utils.js'

export async function installScheduler(args: string[]): Promise<void> {
  const intervalIdx = args.indexOf('--interval')
  const parsedInterval = intervalIdx !== -1 ? Number.parseInt(args[intervalIdx + 1] ?? '30', 10) : 30
  const interval = Math.max(1, Math.min(1440, Number.isFinite(parsedInterval) ? parsedInterval : 30))
  const bin = which('ots-mcp')

  if (process.platform === 'win32') {
    // Without ots-mcp in the PATH, Node runs this file: Windows would open a .js with something else.
    const [program, programArgs] = bin ? [bin, 'check-pending'] : [process.execPath, `"${process.argv[1]}" check-pending`]
    // Random per-invocation directory instead of a predictable path in the
    // shared temp dir (TOCTOU hardening), removed as soon as schtasks is done.
    const workDir = mkdtempSync(join(tmpdir(), 'ots-mcp-'))
    const xmlPath = join(workDir, 'task.xml')
    try {
      writeFileSync(xmlPath, `<?xml version="1.0"?>
<Task xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers><TimeTrigger>
    <Repetition><Interval>PT${interval}M</Interval><StopAtDurationEnd>false</StopAtDurationEnd></Repetition>
    <StartBoundary>2020-01-01T00:00:00</StartBoundary><Enabled>true</Enabled>
  </TimeTrigger></Triggers>
  <Actions><Exec>
    <Command>${escapeXml(program)}</Command>
    <Arguments>${escapeXml(programArgs)}</Arguments>
  </Exec></Actions>
</Task>`)
      execFileSync('schtasks', ['/create', '/tn', 'ots-mcp-check-pending', '/xml', xmlPath, '/f'])
    } finally {
      rmSync(workDir, { recursive: true, force: true })
    }
    process.stdout.write(`Scheduler installed: runs every ${interval} minutes\n`)
  } else {
    process.stdout.write(`Add to crontab (run: crontab -e):\n`)
    process.stdout.write(`*/${interval} * * * * "${bin ?? process.argv[1]}" check-pending\n`)
  }
}
