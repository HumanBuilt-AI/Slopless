import { ZodError } from 'zod'
import { Problem } from './model'
import type { Store } from './store'
export const supabaseURL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')
export const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export function originFor(req: Request) {
  const host = req.headers.get('host') || ''
  const origin = process.env.SLOPLESS_ORIGIN?.replace(/\/$/, '')
  if (supabaseURL || publicKey || origin || process.env.VERCEL) {
    if (!supabaseURL || !publicKey || !origin || !origin.startsWith('https://'))
      throw new Problem(503, 'Hosted configuration is incomplete.')
    if (new URL(origin).host !== host) throw new Problem(403, 'Use the configured Slopless domain.')
    return origin
  }
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new Problem(403, 'Local access only.')
  return 'http://' + host
}
export async function access(req: Request, mcp = false): Promise<Store> {
  const origin = originFor(req)
  const sender = req.headers.get('origin')
  if (sender && sender !== origin) throw new Problem(403, 'Request origin does not match.')
  if (!mcp && req.headers.get('x-slopless') !== '1')
    throw new Problem(403, 'Open the Slopless app.')
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] || ''
  if (supabaseURL && publicKey) {
    if (!token) throw new Problem(401, 'Sign in to Slopless.')
    return (await import('./cloud')).cloudStore(supabaseURL, publicKey, token, mcp)
  }
  return (await import('./local')).localStore(undefined, mcp ? token : undefined)
}
export function failure(e: unknown, req?: Request) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (req && e instanceof Problem && e.status === 401)
    headers.set(
      'WWW-Authenticate',
      supabaseURL
        ? 'Bearer resource_metadata="' +
            originFor(req) +
            '/.well-known/oauth-protected-resource/mcp"'
        : 'Bearer realm="Slopless"',
    )
  if (e instanceof Problem)
    return Response.json({ error: e.message }, { status: e.status, headers })
  if (e instanceof ZodError || e instanceof SyntaxError)
    return Response.json(
      { error: 'Check the required fields, URL and text lengths.' },
      { status: 400, headers },
    )
  console.error('Slopless request failed', e instanceof Error ? e.name : 'unknown')
  return Response.json(
    { error: 'Could not complete the request. Please retry.' },
    { status: 500, headers },
  )
}
