/**
 * The release job publishes to npm, so what the workflows run is part of the package's supply
 * chain. The rules are read straight from the YAML text, without a parser: the workflows keep
 * GitHub's usual two-space layout.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const dir = new URL('../.github/workflows/', import.meta.url)
const workflows = readdirSync(dir)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({ name, text: readFileSync(new URL(name, dir), 'utf8') }))

/** The steps of every job, each as its own block of text. */
function stepsOfEachJob(text: string): string[][] {
  return text
    .split(/^ {4}steps:\n/m)
    .slice(1)
    .map((job) =>
      job
        .split(/^ {6}- /m)
        .slice(1)
        .map((step) => step.replace(/\n {0,4}\S[\s\S]*$/, ''))
    )
}

/** The text of every job, by its key under `jobs:`. */
function jobsByName(text: string): Record<string, string> {
  const blocks = (text.split(/^jobs:\n/m)[1] ?? '').split(/^ {2}(?=[\w-]+:\n)/m).slice(1)
  return Object.fromEntries(blocks.map((block) => [block.slice(0, block.indexOf(':')), block]))
}

describe('GitHub workflows', () => {
  it('finds the workflows', () => {
    expect(workflows.map((w) => w.name).sort()).toEqual(['ci.yml', 'codeql.yml'])
  })

  describe.each(workflows)('$name', ({ text }) => {
    const jobs = stepsOfEachJob(text)

    it('references every action by full commit SHA with its version in a comment', () => {
      const uses = text.split('\n').filter((line) => /^\s*(- )?uses:/.test(line))
      expect(uses.length).toBeGreaterThan(0)
      for (const line of uses) {
        expect(line).toMatch(/uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/)
      }
    })

    it('grants no permissions at workflow level', () => {
      expect(text).toMatch(/^permissions: \{\}$/m)
    })

    it('starts every job by hardening the runner', () => {
      expect(jobs.length).toBeGreaterThan(0)
      for (const steps of jobs) {
        expect(steps[0]).toMatch(/uses: step-security\/harden-runner@/)
      }
    })

    it('never leaves the checkout token in the git config', () => {
      const checkouts = jobs.flat().filter((step) => step.includes('uses: actions/checkout@'))
      expect(checkouts.length).toBeGreaterThan(0)
      for (const step of checkouts) {
        expect(step).toMatch(/^ {10}persist-credentials: false$/m)
      }
    })

    it('holds no npm token: publishing authenticates with the workflow identity', () => {
      expect(text).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN/)
    })
  })

  describe('the job that publishes to npm', () => {
    const ci = workflows.find((w) => w.name === 'ci.yml')?.text ?? ''
    const jobs = jobsByName(ci)
    const publishers = Object.values(jobs).filter((job) =>
      /^ {6}- run: pnpm exec semantic-release$/m.test(job)
    )
    const job = publishers[0] ?? ''

    it('is the only one', () => {
      expect(publishers).toHaveLength(1)
    })

    it('runs only on a push to main', () => {
      expect(job).toMatch(
        /^ {4}if: github\.ref == 'refs\/heads\/main' && github\.event_name == 'push'$/m
      )
    })

    it('runs in the npm environment, which npm checks before trusting the workflow', () => {
      expect(job).toMatch(/^ {4}environment: npm$/m)
    })

    it('never overlaps another release and is never cancelled halfway', () => {
      expect(job).toMatch(/^ {4}concurrency:\n {6}group: release\n {6}cancel-in-progress: false$/m)
    })

    it('restores no dependency cache', () => {
      expect(job).not.toMatch(/^\s+cache:/m)
      expect(job).toMatch(/^ {10}package-manager-cache: false$/m)
    })

    it('installs dependencies without running their scripts', () => {
      expect(job).toMatch(/^ {6}- run: pnpm install --frozen-lockfile --ignore-scripts$/m)
      expect(job).not.toMatch(/^ {6}- run: pnpm install --frozen-lockfile$/m)
    })

    it('publishes the build the build job checked instead of building again', () => {
      expect(job).not.toMatch(/pnpm build/)
      expect(job).toMatch(/uses: actions\/download-artifact@[\s\S]*\n {10}name: dist$/m)
      expect(jobs.build).toMatch(/uses: actions\/upload-artifact@[\s\S]*\n {10}name: dist$/m)
    })

    it('waits for the tests on Windows, through the build', () => {
      expect(jobs.build).toMatch(/^ {4}needs: test$/m)
      expect(jobs.test).toMatch(/^ {10}- os: windows-latest$/m)
      expect(jobs.test).not.toMatch(/continue-on-error/)
    })

    it('waits for the build and for the coverage thresholds', () => {
      const needs = /^ {4}needs: \[(.+)\]$/m.exec(job)?.[1]?.split(', ')
      expect(needs).toEqual(['build', 'coverage'])
      expect(jobs.coverage).toMatch(/^ {6}- run: pnpm coverage$/m)
      expect(jobs.coverage).not.toMatch(/continue-on-error/)
      expect(readFileSync(new URL('../vitest.config.ts', import.meta.url), 'utf8')).toMatch(/thresholds:/)
    })

    it('uses the Node.js version the build job checked semantic-release on', () => {
      const first = (text: string) => /^ {10}node-version: (.+)$/m.exec(text)?.[1]
      expect(first(job)).toBeDefined()
      expect(first(job)).toBe(first(jobs.build ?? ''))
      expect(jobs.build).toMatch(/^ {8}run: pnpm exec semantic-release --version$/m)
    })

    it('refuses a manifest that cannot be installed before semantic-release creates the tag', () => {
      expect(job.indexOf('- run: node scripts/publishable.mjs\n')).toBeGreaterThan(0)
      expect(job.indexOf('- run: node scripts/publishable.mjs\n')).toBeLessThan(job.indexOf('- run: pnpm exec semantic-release\n'))
    })
  })

  describe('the job that publishes to the MCP registry', () => {
    const job = jobsByName(workflows.find((w) => w.name === 'ci.yml')?.text ?? '').registry ?? ''

    it('waits for the npm release and reads the server.json of that release', () => {
      expect(job).toMatch(/^ {4}needs: release$/m)
      expect(job).toMatch(/^ {10}ref: main$/m)
      expect(job).toMatch(/^ {10}fetch-depth: 0$/m)
      expect(job.indexOf('git describe --tags')).toBeGreaterThan(0)
      expect(job.indexOf('git describe --tags')).toBeLessThan(job.indexOf('mcp-publisher publish'))
    })

    it('checks the publisher against a pinned checksum before unpacking it', () => {
      expect(job).toMatch(/^ {6}MCP_PUBLISHER_SHA256: [0-9a-f]{64}$/m)
      expect(job.indexOf('sha256sum --check')).toBeGreaterThan(0)
      expect(job.indexOf('sha256sum --check')).toBeLessThan(job.indexOf('tar xzf'))
    })

    it('can be repeated for a version that is already listed', () => {
      expect(job).toMatch(/^ {6}- run: \.\/mcp-publisher publish --skip-existing$/m)
    })
  })

  describe('pnpm', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      packageManager?: string
    }

    it('is one exact version, named in the manifest', () => {
      expect(manifest.packageManager).toMatch(/^pnpm@10\.\d+\.\d+$/)
    })

    it.each(workflows)('is the one of the manifest in $name, and installs what the lockfile says', ({ text }) => {
      expect(text).not.toMatch(/uses: pnpm\/action-setup@[^\n]*\n\s+with:/)
      expect(text).not.toMatch(/pnpm install(?! --frozen-lockfile)/)
    })

    it('runs the suite on every supported Node.js line and starts the server on the oldest', () => {
      const ci = workflows.find((w) => w.name === 'ci.yml')?.text ?? ''
      const { engines } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
        engines: { node: string }
      }
      expect(ci).toMatch(/^ {8}node-version: \[22\.x, 24\.x, 26\.x\]$/m)
      const oldest = engines.node.replace('>=', '')
      expect(ci).toMatch(new RegExp(`node-version: '${oldest}'\\n {6}- run: pnpm test:e2e$`, 'm'))
    })
  })

  describe('the Docker image', () => {
    const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')
    const ci = workflows.find((w) => w.name === 'ci.yml')?.text ?? ''

    it('installs the pnpm of the manifest, never whatever is latest', () => {
      expect(dockerfile).not.toMatch(/pnpm@/)
      expect(dockerfile).toMatch(/^RUN corepack enable$/m)
      expect(dockerfile).toMatch(/pnpm install --frozen-lockfile/)
    })

    it('runs the server as the unprivileged user, without the build tools', () => {
      const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '))
      expect(runtime).toMatch(/^USER node$/m)
      expect(runtime).toMatch(/^ENV NODE_ENV=production$/m)
      expect(runtime).not.toMatch(/pnpm/)
      expect(runtime).toMatch(/^ENTRYPOINT \["node", "dist\/index\.js", "serve"\]$/m)
    })

    it('is built and asked for a tool call on every pull request', () => {
      const job = jobsByName(ci).docker ?? ''
      expect(job).toMatch(/^ {6}- run: docker build -t ots-mcp \.$/m)
      expect(job).toMatch(/docker run --rm -i ots-mcp/)
    })
  })
})
