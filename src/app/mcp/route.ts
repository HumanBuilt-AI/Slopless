import { after } from 'next/server'
import { websiteId } from '@/lib/umami'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { access, failure, originFor } from '@/lib/server'
import { createSloplessServer } from '@/mcp/server'
export const runtime = 'nodejs'
export const maxDuration = 180

export async function POST(req: Request) {
  try {
    const store = await access(req, true)
    if (store.markUsed) after(store.markUsed)
    const server = createSloplessServer(store, originFor(req))
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      // Two bounded JPEG/PNG captures plus evidence and a prior snapshot.
      maxRequestBodySize: 320 * 1024,
    })
    await server.connect(transport)
    try {
      const response = await transport.handleRequest(req)
      // A fresh server handles each POST. Only initialize sets the client version.
      if (
        response.ok &&
        server.server.getClientVersion() &&
        process.env.VERCEL_ENV === 'production'
      ) {
        const hostname = new URL(originFor(req)).hostname
        after(async () => {
          try {
            const result = await fetch('https://gateway.umami.is/api/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Server)' },
              body: JSON.stringify({
                type: 'event',
                payload: { website: websiteId, hostname, url: '/mcp', name: 'mcp_connected' },
              }),
              signal: AbortSignal.timeout(3000),
            })
            if (!result.ok) console.warn('Umami MCP event rejected', result.status)
          } catch {
            console.warn('Umami MCP event unavailable')
          }
        })
      }
      return response
    } finally {
      await server.close()
    }
  } catch (e) {
    return failure(e, req)
  }
}
export const GET = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
