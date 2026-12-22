import { supabaseURL, originFor, failure } from '@/lib/server'
export function GET(req: Request) {
  if (!supabaseURL) return new Response(null, { status: 404 })
  try {
    return Response.json({
      resource_name: 'Slopless',
      resource: originFor(req) + '/mcp',
      authorization_servers: [supabaseURL + '/auth/v1'],
      bearer_methods_supported: ['header'],
      scopes_supported: ['openid', 'email', 'profile'],
    })
  } catch (e) {
    return failure(e)
  }
}
