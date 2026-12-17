import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { access, failure, originFor } from '@/lib/server'
import { createSloplessServer } from '@/mcp/server'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const store = await access(req, true)
    const server = createSloplessServer(store, originFor(req))
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      // Two bounded JPEG/PNG captures plus evidence and a prior snapshot.
      maxRequestBodySize: 320 * 1024,
    })
    await server.connect(transport)
    try {
      return await transport.handleRequest(req)
    } finally {
      await server.close()
    }
  } catch (e) {
    return failure(e, req)
  }
}
export const GET = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
