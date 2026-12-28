import { createClient } from '@supabase/supabase-js'
import type { CreativeHistory } from './creative-history'
import { Problem } from './model'

// Only called after session verification. The service client bypasses RLS, so all
// reads and writes bind the verified owner, including lookups by opaque ID.
export function cloudHistory(url: string, key: string, owner: string): CreativeHistory {
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const table = () => admin.from('slo_creative_history')
  function check(error: unknown) {
    if (error)
      throw new Problem(503, 'Creative history is unavailable. Check the history migration.')
  }
  return {
    async list(offset) {
      const { data, error } = await table()
        .select('id,project,task,created,phase,winner')
        .eq('owner', owner)
        .order('created', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + 20)
      check(error)
      return data ?? []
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
  }
}
