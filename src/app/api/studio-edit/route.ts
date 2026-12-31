import { studioEnabled } from '@/lib/features'
import { access, failure } from '@/lib/server'
import { Problem } from '@/lib/model'
import { directEdit } from '@/lib/studio-director'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  if (!studioEnabled)
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  try {
    const store = await access(req)
    if (store.guest || !process.env.OPENAI_API_KEY)
      throw new Problem(403, 'AI edits are unavailable. Turn off AI to use local editing.')
    if (Number(req.headers.get('content-length')) > 400000)
      throw new Problem(413, 'This poster preview is too large.')
    const body = await req.text()
    if (body.length > 400000) throw new Problem(413, 'This poster preview is too large.')
    return Response.json(await directEdit(JSON.parse(body), req.signal), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (e) {
    return failure(e)
  }
}
