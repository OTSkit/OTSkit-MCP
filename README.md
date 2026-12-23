<p align="center">
  <img src="docs/header.png" alt="OTSkit MCP" width="480" />
</p>

# @otskit/mcp

[![CI](https://github.com/OTSkit/OTSkit-MCP/actions/workflows/ci.yml/badge.svg)](https://github.com/OTSkit/OTSkit-MCP/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@otskit/mcp.svg)](https://www.npmjs.com/package/@otskit/mcp)
[![npm downloads](https://img.shields.io/npm/dt/@otskit/mcp.svg)](https://www.npmjs.com/package/@otskit/mcp)
[![TypeScript](https://img.shields.io/npm/dependency-version/@otskit/mcp/dev/typescript?label=TypeScript)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/node/v/@otskit/mcp)](https://nodejs.org)
[![Coverage](https://codecov.io/gh/OTSkit/OTSkit-MCP/branch/main/graph/badge.svg)](https://codecov.io/gh/OTSkit/OTSkit-MCP)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=OTSkit_OTSkit-MCP&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=OTSkit_OTSkit-MCP)
[![License](https://img.shields.io/npm/l/@otskit/mcp)](LICENSE)

OpenTimestamps MCP server - stamp, upgrade, and verify Bitcoin timestamps via AI agents.

Exposes a set of tools to any MCP-compatible agent so it can timestamp documents, monitor confirmation status, and verify proofs against the Bitcoin blockchain - all from a conversation.

> This is an independent implementation of the OpenTimestamps protocol. It is not affiliated with, endorsed by, or maintained by the OpenTimestamps project.

<a href="https://glama.ai/mcp/servers/@OTSkit/OTSkit-MCP">
  <img width="380" height="200" src="https://glama.ai/mcp/servers/@OTSkit/OTSkit-MCP/badge" alt="OTSkit MCP server on Glama — security, license and quality rating plus download count" />
</a>

> **Note on confirmation times:** After stamping, a proof is `pending` until Bitcoin confirms it. Confirmations typically arrive within **~60 minutes**, but can take **several hours** during network congestion. Use `ots-mcp watch` or `upgrade_timestamp` to monitor. A pending proof is not a failed proof.

## Install

```bash
npm install -g @otskit/mcp
```

## Agent setup

```bash
ots-mcp setup claude        # Claude Desktop
ots-mcp setup claude-code   # Claude Code CLI
ots-mcp setup codex         # Codex CLI
```

Each command writes the MCP entry into the agent's config file, makes a `.bak` backup if the file already exists, and skips if `ots-mcp` is already configured. Restart the agent afterwards to apply the changes.

## CLI commands

| Command | Description |
|---|---|
| `ots-mcp serve` | Start the MCP server (stdio transport) |
| `ots-mcp stamp <sha256>` | Stamp a SHA-256 hash against Bitcoin calendars |
| `ots-mcp upgrade <id>` | Check if a pending stamp has been confirmed |
| `ots-mcp verify <id>` | Verify a stamp against Bitcoin |
| `ots-mcp list [status]` | List stamps (`pending` / `confirmed` / `failed`) |
| `ots-mcp watch [minutes]` | Monitor pending stamps and attempt due upgrades (default: 30 min, minimum: 15 min) |
| `ots-mcp check-pending` | Run one upgrade pass over all pending stamps |
| `ots-mcp scheduler install\|remove\|status` | Manage OS-level scheduler for auto-upgrades |
| `ots-mcp backup [dest]` | Backup the SQLite database |
| `ots-mcp setup <claude\|claude-code\|codex>` | Configure MCP for an agent |

## MCP tools exposed to agents

| Tool | Description |
|---|---|
| `create_timestamp` | Stamp a SHA-256 hash against the public OpenTimestamps aggregators |
| `upgrade_timestamp` | Check if a pending stamp has been confirmed in Bitcoin |
| `verify_timestamp` | Verify a stamp - proves hash existed before a given Bitcoin block |
| `verify_external_proof` | Verify a local file against its external `.ots` proof, without changing the local stamp store |
| `inspect_timestamp` | Inspect a stored proof file without network calls |
| `list_pending` | List stamps with status, retry count, and filters |
| `watch` | Open a terminal window monitoring pending stamps and attempting due upgrades (macOS and Windows; elsewhere it answers with the command to run) |
| `hash_file` | Compute the SHA-256 of a local file and return it as a 64-char hex string (no network calls) |
| `stamp_file` | Compute SHA-256 of a local file and stamp it on Bitcoin in one step |

`hash_file`, `stamp_file` and `verify_external_proof` read files from the disk of the machine the server runs on. Unless `preserve_whitelist` is set, they read any file the server's user can read: see [Which files the tools may read](#which-files-the-tools-may-read).

A tool that fails answers with a result marked `isError`. A name that is not in this table is a JSON-RPC error instead: code `-32602`, with `{ "error": "unknown_tool", "tool": "<name>" }` in `data`.

## Data directory

All data is stored in `~/.ots-mcp/`:

```text
~/.ots-mcp/
  db.sqlite        # SQLite database (one row per stamp)
  proofs/          # One <id>.ots per stamp: the proof itself
  config.json      # Optional config overrides
```

Set the environment variable `OTS_MCP_DATA_DIR` to keep all of it, `config.json` included, in another directory. It is read by the server and by every CLI command, so set it wherever either one runs: in the `env` of the agent's MCP entry and in the shell or scheduler that runs `ots-mcp`.

`ots-mcp backup` copies `db.sqlite` only. The proofs are in `proofs/`: back that directory up as well.

## Configuration

Create `~/.ots-mcp/config.json` to override defaults:

```json
{
  "stamp_enabled": true,
  "scheduler_interval_minutes": 30,
  "retry_max_attempts": 20,
  "calendar_timeout_ms": 10000,
  "calendars": [
    "https://a.pool.opentimestamps.org",
    "https://b.pool.opentimestamps.org",
    "https://a.pool.eternitywall.com",
    "https://ots.btc.catallaxy.com"
  ]
}
```

`calendars` is where stamps are sent. It takes two to ten of the four aggregators above or of the four calendars behind them (`alice.btc.calendar.opentimestamps.org`, `bob.btc.calendar.opentimestamps.org`, `finney.calendar.eternitywall.com`, `btc.calendar.catallaxy.com`), so a file written for 0.10 keeps working.

If `config.json` is not valid JSON, has a key the server does not know or a value out of range, no tool runs: each call to one of the tools above answers `config_invalid` and names the field. The server never falls back to its defaults, because they would lift the restrictions the file imposes (`preserve_whitelist`, `stamp_enabled`). Correct the file and call again; no restart is needed.

The other keys:

| Key | Default | What it does |
|---|---|---|
| `stamp_enabled` | `true` | `false` turns every tool off: each answers `feature_disabled`. |
| `preserve_enabled` | `true` | `false` turns `stamp_file` off. `hash_file` and `verify_external_proof` still read files. |
| `preserve_whitelist` | `[]` | The directories `hash_file`, `stamp_file` and `verify_external_proof` may read from. Empty means any file: see below. |
| `preserve_max_bytes` | `104857600` (100 MiB) | The largest file those three tools will hash. Up to 10 GiB. A `.ots` given to `verify_external_proof` has its own limit of 1 MiB. |
| `preserve_max_files` | `10000` | Accepted, 1 to 100000, and has no effect in this version. |
| `log_file` | `<data directory>/ots-mcp.log` | Accepted, and has no effect in this version: the server writes no log file. |

### Which files the tools may read

`preserve_whitelist` is empty by default, and an empty list is no restriction: `hash_file`, `stamp_file` and `verify_external_proof` accept the path of any regular file that the user running the server can read. Whatever agent is connected to the server can hash or stamp any of them.

To limit them, list the directories they may read from:

```json
{
  "preserve_whitelist": ["/Users/me/Documents/contracts", "/Users/me/evidence"]
}
```

A file is accepted if it is inside one of them, at any depth. Symbolic links are resolved first, in the path and in the listed directory, so a link that leads out of a listed directory is refused (`path_not_allowed`). A listed directory that does not exist allows nothing. Use absolute paths: a relative one is read from the directory the server was started in.

## Verification results

`verify_timestamp` and `verify_external_proof` answer with one of four states:

| `status` | Meaning |
|---|---|
| `confirmed` | The proof commits the hash to a Bitcoin block. The block header comes from blockstream.info and its hash must match what mempool.space reports for that height. |
| `pending` | The proof names a calendar that has still to confirm it, and holds no Bitcoin attestation yet. |
| `invalid` | The proof is unreadable, is for another file, or does not match its block. |
| `indeterminate` | No verdict. `code` says why: an explorer did not answer or the two disagree (ask again later), or the proof is one the server will not judge, such as a SHA-1 proof (asking again does not help). Until 0.10 this was `network_error`. |

A `pending` answer, like the one to a new stamp, says which calendars the proof names. `calendars` lists those among the eight above; `other_calendars` counts any other. Their addresses are left out because whoever made the proof wrote them, and a model reads the answer. A stamp sent to an aggregator names the calendar behind it: `a.pool.opentimestamps.org` gives `alice.btc.calendar.opentimestamps.org`. Until 0.10 `calendars` was the configured list, whatever the proof said.

## Security

To report a vulnerability, see the [security policy](https://github.com/OTSkit/OTSkit-MCP/blob/main/SECURITY.md). Please do not open a public issue for it.

## Development

```bash
pnpm install
pnpm build       # production build
pnpm dev         # watch mode
pnpm typecheck
pnpm test        # run tests
```

## Dependencies

- [`@otskit/client`](https://github.com/OTSkit/OTSkit-client) - OTS calendar client (brings in [`@otskit/core`](https://github.com/OTSkit/OTSkit-core), the protocol engine)
- [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) - MCP SDK
- `node-sqlite3-wasm` - local database (pure WASM, no native compilation)

Requires Node.js >= 22.12.

## Support

For bug reports and questions, open a [GitHub issue](https://github.com/OTSkit/OTSkit-MCP/issues). For commercial support or integration consulting, contact [alex@alexalves87.dev](mailto:alex@alexalves87.dev?subject=OTSkit%20integration).
