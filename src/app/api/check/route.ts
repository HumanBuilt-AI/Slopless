import { fileCheckLimit, readFileCheck, sealCapture } from '@/lib/file-check-pass'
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
    const key = await passKey()
    const { task, logos } = readFileCheck(uploadPass(req, fileCheckLimit), key)
    const bytes = Buffer.from(await req.arrayBuffer())
    if (!bytes.length || bytes.length > fileCheckLimit)
      throw new Problem(413, 'Send a file up to 4 MB.')
    const { render, ...measured } = await inspectFile(bytes, task, logos)
    return Response.json(
      {
        level: 'measured',
        ...measured,
        ...(render && {
          review_capture: { width: render.width, capture_code: sealCapture(render.pixels, key) },
          review_capture_use:
            'To add this render to review_design, put review_capture in captures. For a page screenshot taken at 2x, change width to the viewport width. Works for 60 minutes.',
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (e) {
    return failure(e)
  }
}
