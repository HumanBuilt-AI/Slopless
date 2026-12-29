import { createClient } from '@supabase/supabase-js'
import { finishedEvents, finishedPhase, withCover, type CreativeHistory } from './creative-history'
import { Problem } from './model'

// Only called after session verification. The service client bypasses RLS, so all
// reads and writes bind the verified owner, including lookups by opaque ID.
export function cloudHistory(url: string, key: string, owner: string): CreativeHistory {
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const table = () => admin.from('slo_creative_history')
  function check(error: unknown) {
    if (error) throw new Problem(503, 'Work is unavailable. Check the history migration.')
  }
  return {
    async list(offset) {
      const { data, error } = await table()
        .select('id,project,task,created,phase,winner,choice')
        .eq('owner', owner)
        .order('created', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + 20)
      check(error)
      if (!data?.length) return []
      // Attempt numbers only. The artwork itself is large and loads one image at a time.
      const art = await admin
        .from('slo_creative_art')
        .select('id,attempt')
        .eq('owner', owner)
        .in(
          'id',
          data.map((s) => s.id),
        )
      check(art.error)
      const last = new Map<string, number>()
      for (const { id, attempt } of art.data ?? [])
        last.set(id, Math.max(attempt, last.get(id) ?? 0))
      return data.map(({ choice, ...s }) => withCover(s, choice, last.get(s.id)))
    },
    async get(id) {
      const { data, error } = await table()
        .select('id,project,task,created,phase,winner,brief,events,choice,version')
        .eq('owner', owner)
        .eq('id', id)
        .maybeSingle()
      check(error)
      return data
    },
    async image(id, attempt) {
      const { data, error } = await admin
        .from('slo_creative_art')
        .select('data')
        .eq('owner', owner)
        .eq('id', id)
        .eq('attempt', attempt)
        .maybeSingle()
      check(error)
      return data?.data ?? null
    },
    async update(id, version, choice) {
      const query = choice ? table().update({ choice, version: version + 1 }) : table().delete()
      const { data, error } = await query
        .eq('owner', owner)
        .eq('id', id)
        .eq('version', version)
        .select('id')
        .maybeSingle()
      check(error)
      return !!data
    },
    async add(id, brief, image) {
      const { project, task, created } = brief
      const { error } = await table().insert({
        owner,
        id,
        project,
        task,
        created,
        brief,
        phase: finishedPhase,
        events: finishedEvents,
      })
      if (error?.code === '23505') return false
      check(error)
      const art = await admin
        .from('slo_creative_art')
        .insert({ owner, id, attempt: 1, data: image })
      if (art.error) {
        // Never leave an entry behind without its image.
        await table().delete().eq('owner', owner).eq('id', id)
        check(art.error)
      }
      return true
    },
  }
}
