// Refuses to publish while @otskit/client comes from anywhere but the registry. During the
// work towards client 2.0 it is a local tarball (with core pinned to another one), and a
// package published like that cannot be installed.
import { readFileSync } from 'node:fs'
import { argv, exit, stderr } from 'node:process'

const manifest = JSON.parse(readFileSync(argv[2] ?? 'package.json', 'utf8'))
const client = manifest.dependencies?.['@otskit/client']
const core = manifest.pnpm?.overrides?.['@otskit/core']
if (!/^\^\d+\.\d+\.\d+$/.test(client ?? '') || core !== undefined) {
  stderr.write(
    `Not publishable: @otskit/client is ${JSON.stringify(client)} and the @otskit/core override is ${JSON.stringify(core)}; ` +
      'the first must be a range such as ^2.0.0 and the second must be gone\n',
  )
  exit(1)
}
