# Security Policy

This policy covers `@otskit/mcp`, the MCP server. The libraries it is built on have their own:
[`@otskit/client`](https://github.com/OTSkit/OTSkit-client/blob/main/SECURITY.md), which talks to
calendars and block explorers, and
[`@otskit/core`](https://github.com/OTSkit/OTSkit-core/blob/main/SECURITY.md), which reads and
writes the proofs. The other OTSkit packages follow the
[organization policy](https://github.com/OTSkit/.github/blob/main/SECURITY.md).

## Reporting a vulnerability

Report it privately through GitHub:

https://github.com/OTSkit/OTSkit-MCP/security/advisories/new

If you cannot use GitHub, write to the contact address in the
[organization policy](https://github.com/OTSkit/.github/blob/main/SECURITY.md).

Do not open a public issue, pull request or discussion for a suspected vulnerability.

Please include the version of `@otskit/mcp`, the Node.js version, the MCP host you use, the tool
you called and its arguments, your `config.json` if you have one, what you expected and what
happened. Do not send confidential documents or `.ots` proofs that belong to real customers: a
reduced or synthetic file is enough.

A reasonable suspicion is enough to report. You do not need to rate the severity first.

## Supported versions

Security fixes ship in the latest published version only. Versions 1.0.0 and 1.0.1 were
published by mistake and were never supported.

Reports about older versions are still welcome, so that affected users can be told.

## What counts as a vulnerability

The server runs on your machine with your permissions and takes its orders from an AI agent. It
treats the arguments of every tool call, every file it is pointed at and every answer of a
calendar or a block explorer as untrusted. A report is in scope when a tool call, a file or a
server answer alone:

- makes a tool read, hash or stamp a file outside the directories of `preserve_whitelist` when
  that list is set, for example through a symbolic link or `..`
- runs a tool that `config.json` disables, or makes the server ignore a `config.json` that is
  there
- makes the server write anywhere else than its data directory
- makes `verify_timestamp` or `verify_external_proof` answer `confirmed` for a proof that does
  not commit that file to the block the explorers report
- makes the server send anything about your files other than their SHA-256 digest, or send the
  digest anywhere else than to the configured calendars
- costs time, memory, disk or requests far out of proportion to the documented limits
- runs arbitrary code

A well-founded suspicion about the integrity of the official npm package or of its release
process is also in scope.

## Where the guarantee ends

These are the responsibility of the MCP host, of the agent, or of the servers the package talks
to. Report bugs in them as public issues:

- **What the agent decides to call.** The server does what a tool call asks within its
  configuration. An agent that is tricked into calling a tool, and which calls the host lets
  through without asking you, are matters of the host.
- **An empty `preserve_whitelist`.** Without the list, the file tools accept any path your user
  can read. That is the default.
- **What `confirmed` means.** The limits are those of
  [`@otskit/client`](https://github.com/OTSkit/OTSkit-client/blob/main/SECURITY.md): two
  explorers that lie together are believed.
- **Calendars and explorers.** Their availability and honesty, and what they do with the digests
  they receive.
- **Access to your machine.** Anyone who can already edit `config.json`, the database or the
  installed package, or run code as your user.

If you are unsure which component is at fault, report it privately and we will route it.

## What happens next

- We acknowledge your report within 7 days. If you hear nothing, use the other channel.
- We confirm the impact with you and coordinate privately with `@otskit/client` and
  `@otskit/core` when they are affected.
- There is no fixed deadline for a fix; it depends on the impact. We disclose the
  vulnerability when a fixed version is published, and no later than 90 days after your report
  unless we agree otherwise with you.
- Fixes are announced as a
  [GitHub Security Advisory](https://github.com/OTSkit/OTSkit-MCP/security/advisories)
  with the affected and fixed versions, and credit to you if you want it.
