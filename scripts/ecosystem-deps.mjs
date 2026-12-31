// For the Ecosystem workflow, never for a release: makes this checkout ask for one exact
// @otskit/core and @otskit/client, each a version or the path of a packed tarball, in place of
// the ones its lockfile names. Run `pnpm install --no-frozen-lockfile` after it.
//
//   node scripts/ecosystem-deps.mjs <core> <client>
//   node scripts/ecosystem-deps.mjs --installed      after the install: one copy of each?
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { argv, exit } from 'node:process'

const manifest = new URL('../package.json', import.meta.url)

if (argv[2] === '--installed') {
  const store = readdirSync(new URL('../node_modules/.pnpm/', import.meta.url))
  for (const name of ['core', 'client']) {
    const copies = store.filter((entry) => entry.startsWith(`@otskit+${name}@`))
    console.log(`@otskit/${name}: ${copies.join(', ')}`)
    if (copies.length !== 1) {
      console.error(`expected one copy of @otskit/${name}, found ${copies.length}`)
      exit(1)
    }
  }
  exit(0)
}

const [core, client] = argv.slice(2)
if (!client) {
  console.error('usage: node scripts/ecosystem-deps.mjs <core> <client>')
  exit(2)
}
const spec = (wanted) => (wanted.endsWith('.tgz') ? `file:${resolve(wanted)}` : wanted)
const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
pkg.pnpm.overrides = { ...pkg.pnpm.overrides, '@otskit/core': spec(core), '@otskit/client': spec(client) }
writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`)
console.log(`@otskit/core -> ${spec(core)}\n@otskit/client -> ${spec(client)}`)
