import { handleCallback } from '@vercel/queue'
import { cloudWorker } from '@/lib/cloud'
import { advance, jobSchema } from '@/mcp/dispatch'
import { hasDirector } from '@/mcp/autonomy'
import { tick } from '@/mcp/worker'

export const runtime = 'nodejs'
export const maxDuration = 240

export const POST = handleCallback(
  async (message) => {
    const parsed = jobSchema.safeParse(message)
    if (
      process.env.VERCEL_ENV !== 'production' ||
      !parsed.success ||
      !hasDirector(parsed.data.owner)
    )
      return
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY
    if (!url || !key) throw Error('Creative storage unavailable.')
    const db = cloudWorker(url, key, parsed.data.owner)
    await advance(db.loops, parsed.data, (id) => tick(db, id))
  },
  { visibilityTimeoutSeconds: 300, retry: () => ({ afterSeconds: 30 }) },
)
