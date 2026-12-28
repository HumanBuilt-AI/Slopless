import { finishedLimit, readPass, saveFinished } from '@/lib/finished'
import { failure, originFor, supabaseURL } from '@/lib/server'
import { Problem } from '@/lib/model'

export const runtime = 'nodejs'
export const maxDuration = 60

async function open(token: string) {
  if (!supabaseURL) {
    const { finishedKey, localStore } = await import('@/lib/local')
    return { pass: readPass(token, finishedKey()), history: localStore().history! }
  }
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Problem(503, 'Creative history is unavailable.')
  const pass = readPass(token, key)
  // The signature proves Slopless issued this pass to a verified account.
  return {
    pass,
    history: (await import('@/lib/history-cloud')).cloudHistory(supabaseURL, key, pass.owner),
  }
}

// An agent holds no browser session. The signed, short-lived pass is its only permission here.
export async function POST(req: Request) {
  try {
    const origin = originFor(req)
    const sender = req.headers.get('origin')
    if (sender && sender !== origin) throw new Problem(403, 'Request origin does not match.')
    const token = req.headers.get('x-upload-pass')
    if (!token) throw new Problem(401, 'Ask your agent for an upload pass.')
    const { pass, history } = await open(token)
    if (Number(req.headers.get('content-length')) > finishedLimit)
      throw new Problem(413, 'Choose an image up to 4 MB.')
    const { id, owner: _owner, expires: _expires, ...piece } = pass
    const saved = await saveFinished(history, piece, Buffer.from(await req.arrayBuffer()), id)
    return Response.json({ saved: true, ...saved }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return failure(e)
  }
}
