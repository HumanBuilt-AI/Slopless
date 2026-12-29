import { finishedLimit, readPass, saveFinished } from '@/lib/finished'
import { failure, supabaseURL, uploadPass } from '@/lib/server'
import { Problem } from '@/lib/model'

export const runtime = 'nodejs'
export const maxDuration = 60

async function open(token: string) {
  if (!supabaseURL) {
    const { finishedKey, localStore } = await import('@/lib/local')
    return { pass: readPass(token, finishedKey()), history: localStore().history! }
  }
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Problem(503, 'Work is unavailable.')
  const pass = readPass(token, key)
  // The signature proves Slopless issued this pass to a verified account.
  return {
    pass,
    history: (await import('@/lib/history-cloud')).cloudHistory(supabaseURL, key, pass.owner),
  }
}

export async function POST(req: Request) {
  try {
    const { pass, history } = await open(uploadPass(req, finishedLimit))
    const { id, owner: _owner, expires: _expires, ...piece } = pass
    const saved = await saveFinished(history, piece, Buffer.from(await req.arrayBuffer()), id)
    return Response.json({ saved: true, ...saved }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return failure(e)
  }
}
