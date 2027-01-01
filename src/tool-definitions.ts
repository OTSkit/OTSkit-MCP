export const TOOL_DEFINITIONS = [
  {
    name: 'create_timestamp',
    description: 'Creates a verifiable Bitcoin timestamp for a SHA-256 hash using the OpenTimestamps protocol. Submits the hash to the public OpenTimestamps aggregators (four by default; at least two must answer) and stores a pending proof locally. Returns a stamp ID to track confirmation status. calendars lists the known calendars the stored proof is waiting for, which are the ones behind the aggregators, and other_calendars counts any other it names. Confirmation typically takes ~60 minutes but can take several hours during network congestion.',
    inputSchema: {
      type: 'object' as const,
      properties: { hash: { type: 'string', description: 'SHA-256 hex digest (64 chars)' } },
      required: ['hash'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: 'upgrade_timestamp',
    description: 'Attempts to upgrade a pending OpenTimestamps proof by fetching the latest merkle tree from the calendars. If Bitcoin has included the timestamp, the proof becomes confirmed and the bitcoin_block is recorded. Safe to call repeatedly — if not yet confirmed, it schedules the next retry automatically. The error cannot_complete means that retrying cannot help, and details says why.',
    inputSchema: {
      type: 'object' as const,
      properties: { id: { type: 'string', description: 'UUID from the stamp record' } },
      required: ['id'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'verify_timestamp',
    description: 'Verifies a timestamp proof against the Bitcoin blockchain: the block is read from blockstream.info and its hash must be the one mempool.space reports for that height. Returns confirmed, pending, invalid, or indeterminate — no verdict; code says why, and so whether asking again can help. When pending, calendars lists the known calendars the proof names and other_calendars counts the rest, whose addresses are not repeated because whoever made the proof wrote them. Records the verdict in the stamp record and in the operations log of this server; it changes no file of the user. Proves that a specific hash existed before a given Bitcoin block height. Does NOT affirm document authorship, content truth, or legal validity — it only provides a cryptographic proof of existence at a point in time.',
    inputSchema: {
      type: 'object' as const,
      properties: { id: { type: 'string', description: 'UUID from the stamp record' } },
      required: ['id'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'verify_external_proof',
    description: 'Verifies an external OpenTimestamps .ots file against its covered local file. If the server has a list of allowed directories (preserve_whitelist), both files must be inside one of them; without a list, any file the server can read is accepted. The covered file uses the preservation size cap and the receipt has a separate 1 MiB cap. It does not read or modify the local stamp store. Returns confirmed, pending, invalid, or indeterminate — no verdict; code says why, and so whether asking again can help. When pending, calendars lists the known calendars the proof names and other_calendars counts the rest, whose addresses are not repeated because whoever made the proof wrote them. A confirmed result proves the file hash existed before the reported Bitcoin block; it does NOT prove authorship, content truth, legal validity, or preservation of linked assets.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        file_path: { type: 'string', description: 'Path to the exact file covered by the proof' },
        proof_path: { type: 'string', description: 'Path to the corresponding .ots proof file' },
      },
      required: ['file_path', 'proof_path'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'inspect_timestamp',
    description: 'Reads a stored proof file from disk without any network calls. Returns proof metadata including size and how many attestations of each kind the file holds: calendar_attestations (pending promises from OTS servers), bitcoin_attestations, litecoin_attestations and unknown_attestations (any other kind, such as Ethereum). A file that cannot be read as a proof is an error (proof_invalid, with the reason in code), as is one over 1 MiB (file_too_large); neither is reported as an empty proof. has_bitcoin_attestation reports only what the file claims — it is a structural check, not evidence that Bitcoin backs the claim. Use verify_timestamp, which checks the block header on-chain, before telling a user that a stamp is confirmed.',
    inputSchema: {
      type: 'object' as const,
      properties: { id: { type: 'string', description: 'UUID from the stamp record' } },
      required: ['id'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_pending',
    description: 'Lists stamp records from the local database with their current status, retry count, and next scheduled upgrade time. Filter by status (pending, confirmed, failed), page through results, or find stamps older than N hours. Use this to monitor the state of all timestamped hashes.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        status: { type: 'string', enum: ['pending', 'confirmed', 'failed', 'timeout'] },
        limit:  { type: 'number', maximum: 200 },
        offset: { type: 'number' },
        older_than_hours: { type: 'number' },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'hash_file',
    description: 'Computes the SHA-256 hash of a local file and returns it as a 64-character hex string. Purely local — no network calls, no data stored. Use this to get the hash before calling create_timestamp, or to verify the integrity of a file independently.',
    inputSchema: {
      type: 'object' as const,
      properties: { path: { type: 'string', description: 'Absolute path to the file' } },
      required: ['path'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'stamp_file',
    description: 'Convenience tool that hashes a local file and stamps it on Bitcoin in one step. Computes the SHA-256 of the file, then submits it to the public OpenTimestamps aggregators. The file contents are never sent externally — only the hash is. Returns a stamp ID for tracking confirmation.',
    inputSchema: {
      type: 'object' as const,
      properties: { path: { type: 'string', description: 'Absolute path to the file to stamp' } },
      required: ['path'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: 'watch',
    description: 'Opens a new terminal window that continuously monitors pending stamps and attempts due upgrades at each interval. Useful for long-running monitoring sessions after stamping. The window remains open so the user can watch confirmation progress in real time. Minimum interval is 15 minutes to avoid hammering OTS calendars. Works on macOS and Windows; elsewhere, or if no window opens, it fails with window_not_opened and the command for the user to run.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        interval_minutes: { type: 'number', description: 'Polling interval in minutes (default: 30, minimum: 15)' },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
]
