import { ZodError } from 'zod'
import { Problem } from './model'
import type { Store } from './store'
export const supabaseURL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')
export const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export function originFor(req: Request) {
  const host = req.headers.get('host') || ''
  if (
    supabaseURL ||
    publicKey ||
    process.env.SLOPLESS_ORIGIN ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV
  ) {
    if (!supabaseURL || !publicKey) throw new Problem(503, 'Hosted configuration is incomplete.')
    return hostedOrigin(host, process.env)
  }
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new Problem(403, 'Local access only.')
  return 'http://' + host
}

// Only deployment metadata may add an origin. Never trust an arbitrary Host or forwarded header.
export function hostedOrigin(host: string, env: Record<string, string | undefined>) {
  const configured = env.SLOPLESS_ORIGIN?.replace(/\/$/, '')
  const previewHosts =
    env.VERCEL_ENV === 'preview' && env.VERCEL === '1'
      ? [env.VERCEL_URL, env.VERCEL_BRANCH_URL].filter((h): h is string => !!h)
      : []
  const candidates = configured ? [configured] : previewHosts.map((h) => 'https://' + h)
  const allowed = candidates.filter((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    return url.protocol === 'https:' && value === url.origin
  })
  if (!allowed.length) throw new Problem(503, 'Hosted configuration is incomplete.')
  const match = allowed.find((value) => new URL(value).host === host)
  if (!match) throw new Problem(403, 'Use the configured Slopless domain.')
  return match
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
    if (mcp && token.startsWith('slop_')) {
      const secret = process.env.SUPABASE_SECRET_KEY
      if (!secret) throw new Problem(503, 'Connection keys are unavailable in this environment.')
      return (await import('./cloud')).keyStore(supabaseURL, secret, token)
    }
    return (await import('./cloud')).cloudStore(supabaseURL, publicKey, token, mcp)
  }
  return (await import('./local')).localStore(undefined, mcp ? token : undefined)
}
// An agent holds no browser session. The signed, short-lived pass is its only permission.
export function uploadPass(req: Request, limit: number) {
  const origin = originFor(req)
  const sender = req.headers.get('origin')
  if (sender && sender !== origin) throw new Problem(403, 'Request origin does not match.')
  const token = req.headers.get('x-upload-pass')
  if (!token) throw new Problem(401, 'Ask your agent for an upload pass.')
  if (Number(req.headers.get('content-length')) > limit)
    throw new Problem(413, 'Send a file up to 4 MB.')
  return token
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
  if (e instanceof Problem && e.status === 503) headers.set('Retry-After', '2')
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
