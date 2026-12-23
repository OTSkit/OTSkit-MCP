import { createRequire } from 'node:module'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js'
import { getDb } from './db/index.js'
import { loadConfig, ConfigError } from './config.js'
import { createTimestamp } from './tools/create-timestamp.js'
import { upgradeTimestamp } from './tools/upgrade-timestamp.js'
import { verifyTimestamp } from './tools/verify-timestamp.js'
import { verifyExternalProof } from './tools/verify-external-proof.js'
import { inspectTimestamp } from './tools/inspect-timestamp.js'
import { listPending } from './tools/list-pending.js'
import { openWatchWindow } from './tools/watch-window.js'
import { stampFile } from './tools/stamp-file.js'
import { hashFileTool } from './tools/hash-file.js'
import { TOOL_DEFINITIONS } from './tool-definitions.js'
import { HashInput, IdInput, PathInput, ListInput, WatchInput, VerifyExternalProofInput, parse } from './schemas.js'
import { featureDisabledError } from './feature-gate.js'

// The manifest is read when the server starts: the release sets the version after the build.
const { version } = createRequire(import.meta.url)('../package.json') as { version: string }

export async function runServer(): Promise<void> {
  let config: ReturnType<typeof loadConfig> | null = null
  const getConfig = () => {
    if (!config) {
      config = loadConfig()
    }
    return config
  }

  const server = new Server(
    { name: 'ots-mcp', version },
    { capabilities: { tools: {} } }
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOL_DEFINITIONS,
  }))

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    // The one failure that is a protocol error and not a tool result: there is no tool to answer.
    if (!TOOL_DEFINITIONS.some(tool => tool.name === name)) {
      throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`, { error: 'unknown_tool', tool: name })
    }
    try {
      const config = getConfig()
      const gate = featureDisabledError(name, config)
      if (gate) return { content: [{ type: 'text', text: JSON.stringify(gate) }], isError: true }
      let result: unknown
      switch (name) {
        case 'create_timestamp':  result = await createTimestamp(parse(HashInput, args), getDb(), config); break
        case 'upgrade_timestamp': result = await upgradeTimestamp(parse(IdInput, args), getDb(), config); break
        case 'verify_timestamp':  result = await verifyTimestamp(parse(IdInput, args), getDb(), config); break
        case 'verify_external_proof': result = await verifyExternalProof(parse(VerifyExternalProofInput, args), config); break
        case 'inspect_timestamp': result = inspectTimestamp(parse(IdInput, args), getDb(), config); break
        case 'list_pending':      result = listPending(parse(ListInput, args), getDb(), config); break
        case 'hash_file':         result = await hashFileTool(parse(PathInput, args), config); break
        case 'stamp_file':        result = await stampFile(parse(PathInput, args), getDb(), config); break
        case 'watch':             result = await openWatchWindow(parse(WatchInput, args).interval_minutes); break
        /* c8 ignore next */
        default: throw new Error(`${name} is listed but has no handler`)
      }
      const isError = Boolean(result && typeof result === 'object' && 'error' in result)
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], isError }
    } catch (e) {
      if (e instanceof ConfigError) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'config_invalid', details: e.message }) }], isError: true }
      }
      const details = String(e)
      const code = details.includes('invalid_params') ? 'invalid_params' : 'internal_error'
      return { content: [{ type: 'text', text: JSON.stringify({ error: code, details }) }], isError: true }
    }
  })

  const exit = () => { try { getDb().close() } catch {} process.exit(0) }
  process.stdin.on('close', exit)
  process.on('SIGTERM', exit)
  process.on('SIGINT', exit)

  const transport = new StdioServerTransport()
  await server.connect(transport)
}
