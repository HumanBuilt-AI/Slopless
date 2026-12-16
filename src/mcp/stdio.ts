import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { fileURLToPath } from 'node:url'
import { localStore } from '../lib/local'
import { createSloplessServer } from './server'

async function main() {
  // An MCP client may start us from a different checkout. Resolve the app's own data and artwork.
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SLOPLESS_ORIGIN ||
    process.env.VERCEL
  ) {
    throw Error(
      'Slopless stdio is for the local SQLite library only. Connect to the hosted /mcp URL for a hosted account.',
    )
  }
  const port = process.env.SLOPLESS_LOCAL_PORT || '3217'
  if (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535)
    throw Error('Invalid SLOPLESS_LOCAL_PORT.')
  const server = createSloplessServer(localStore(), 'http://127.0.0.1:' + port)
  await server.connect(new StdioServerTransport())
}

main().catch((error: unknown) => {
  // stdout belongs to the MCP transport.
  console.error(
    'Slopless failed to start.',
    error instanceof Error ? error.message : 'Check local configuration.',
  )
  process.exitCode = 1
})
