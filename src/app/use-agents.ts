import { useCallback, useEffect, useState } from 'react'
import type { OAuthGrant } from '@supabase/supabase-js'
import type { AgentBriefs, AgentKey, AgentUse } from './agent-grants'
import { cloud, message } from './client'

type UseRow = {
  client_id: string
  last_used: string
  // Missing until the hosted database has the agent briefs migration.
  last_brief?: string | null
  brief_project?: string | null
}

// The agents signed in to this account. They reload when the window regains focus, because people
// connect and use them somewhere else. Nothing loads while inactive.
export function useAgents(active: boolean) {
  const [grants, setGrants] = useState<OAuthGrant[]>()
  const [activity, setActivity] = useState<{ used: AgentUse; briefs: AgentBriefs }>()
  // Undefined while checking. Null until the hosted database has the slo_agent_keys migration.
  const [keys, setKeys] = useState<AgentKey[] | null>()
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!active) return
    let version = 0
    async function refresh() {
      const request = ++version
      // Separate, so connections still list without their last use if this lookup is slow or fails.
      void cloud!
        .from('slo_agent_use')
        .select('*')
        .then(({ data }) => {
          if (!data || request !== version) return
          const rows = data as UseRow[]
          setActivity({
            used: Object.fromEntries(rows.map((u) => [u.client_id, u.last_used])),
            briefs: Object.fromEntries(
              rows.flatMap((u) =>
                u.last_brief
                  ? [[u.client_id, { at: u.last_brief, project: u.brief_project ?? undefined }]]
                  : [],
              ),
            ),
          })
        })
      void cloud!
        .from('slo_agent_keys')
        .select('id,name,created,last_used,last_brief,brief_project')
        .order('created', { ascending: false })
        .then(({ data }) => {
          if (request === version) setKeys((previous) => data ?? previous ?? null)
        })
      try {
        const { data, error } = await cloud!.auth.oauth.listGrants()
        if (error) throw error
        if (request === version) {
          setGrants(data)
          setProblem('')
        }
      } catch (e) {
        if (request === version) setProblem(message(e))
      }
    }
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      version++
      window.removeEventListener('focus', refresh)
    }
  }, [active, attempt])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { grants, setGrants, keys, activity, problem, retry }
}
