import { createClient } from '@supabase/supabase-js'
import { verifiedSession } from '@/lib/cloud'
import { Problem } from '@/lib/model'
import { originFor, failure, publicKey, supabaseURL } from '@/lib/server'

export const maxDuration = 60

export async function DELETE(req: Request) {
  try {
    if (req.headers.get('origin') !== originFor(req) || req.headers.get('x-slopless') !== '1')
      throw new Problem(403, 'Use account settings to delete your account.')
    const secret = process.env.SUPABASE_SECRET_KEY
    if (!supabaseURL || !publicKey || !secret || process.env.VERCEL_ENV === 'preview')
      throw new Problem(503, 'Account deletion is unavailable in this environment.')
    const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) throw new Problem(401, 'Sign in to Slopless.')
    const { user, claims, db } = await verifiedSession(supabaseURL, publicKey, token, false)
    const body = await req.json()
    if (!user.email || body?.email !== user.email || body?.confirm !== 'DELETE')
      throw new Problem(400, 'Confirm your current account before deleting it.')
    // A refreshed access token is not proof of a recent sign-in.
    const cutoff = Date.now() / 1000 - 600
    if (
      !Array.isArray(claims.amr) ||
      !claims.amr.some(
        (a: { method: string; timestamp: number }) =>
          ['password', 'oauth', 'otp', 'passkey'].includes(a.method) && a.timestamp >= cutoff,
      )
    )
      throw new Problem(
        403,
        'Sign out and sign back in, then delete your account within 10 minutes.',
      )

    // A site still on the previous schema cannot cascade a nonempty library.
    // Check before revoking sessions or deleting the first file.
    const schema = await db.from('slo_profiles').select('owner').limit(1)
    if (schema.error)
      throw new Problem(503, 'Account deletion is unavailable. Please try again later.')
    const admin = createClient(supabaseURL, secret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    // Verify the server credential and account before removing anything.
    const check = await admin.auth.admin.getUserById(user.id)
    if (check.error || check.data.user?.id !== user.id)
      throw new Problem(503, 'Account deletion is unavailable. Please try again later.')
    const { error } = await admin.auth.admin.signOut(token, 'global')
    if (error) throw new Problem(403, 'Sign in again before deleting your account.')

    // Storage requires API deletion before the Auth user can be removed.
    // Only the verified user's scoped client can list or remove their files.
    const buckets =
      process.env.SLOPLESS_ORIGINALS === '1' ? ['slopless-originals', 'slopless'] : ['slopless']
    const incomplete = new Problem(
      502,
      'Deletion was interrupted. Some images may already be removed. Sign in again and retry.',
    )
    for (const name of buckets) {
      const bucket = db.storage.from(name)
      for (;;) {
        const { data, error } = await bucket.list(user.id, { limit: 100 })
        if (error || !data) throw incomplete
        if (!data.length) break
        if (data.some((f) => !f.id || !f.name || f.name.includes('/') || f.name === '..'))
          throw incomplete
        const removed = await bucket.remove(data.map((f) => user.id + '/' + f.name))
        if (removed.error || !removed.data?.length) throw incomplete
      }
    }
    if ((await admin.auth.admin.deleteUser(user.id)).error) throw incomplete
    return new Response(null, { status: 204 })
  } catch (error) {
    return failure(error)
  }
}
