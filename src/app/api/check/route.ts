import { fileCheckLimit, readFileCheck } from '@/lib/file-check-pass'
import { inspectFile } from '@/lib/file-checks'
import { failure, supabaseURL, uploadPass } from '@/lib/server'
import { Problem } from '@/lib/model'

export const runtime = 'nodejs'
export const maxDuration = 60

async function passKey() {
  if (!supabaseURL) return (await import('@/lib/local')).finishedKey()
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Problem(503, 'File checks are unavailable.')
  return key
}

// Measures one file and forgets it. Nothing is stored and no AI sees it.
export async function POST(req: Request) {
  try {
    const { task, logos } = readFileCheck(uploadPass(req, fileCheckLimit), await passKey())
    const bytes = Buffer.from(await req.arrayBuffer())
    if (!bytes.length || bytes.length > fileCheckLimit)
      throw new Problem(413, 'Send a file up to 4 MB.')
    return Response.json(
      { level: 'measured', ...(await inspectFile(bytes, task, logos)) },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (e) {
    return failure(e)
  }
}
