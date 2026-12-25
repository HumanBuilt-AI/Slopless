import type { OAuthGrant } from '@supabase/supabase-js'

export type AgentGroup = { name: string; grants: OAuthGrant[] }
// When each client last made a request, by client ID. Sign-ins without one may predate tracking.
export type AgentUse = Record<string, string>

// Agents register a new OAuth client each time they sign in, so one agent can hold several grants.
// They are grouped by name, most recently active first, and never dropped.
export function groupGrants(grants: OAuthGrant[], used: AgentUse = {}): AgentGroup[] {
  const groups = new Map<string, OAuthGrant[]>()
  // A new sign-in counts as recent before its first request.
  const time = (grant: OAuthGrant) =>
    Math.max(Date.parse(grant.granted_at) || 0, Date.parse(used[grant.client.id]) || 0)
  for (const grant of [...grants].sort((a, b) => time(b) - time(a))) {
    const group = groups.get(grant.client.name)
    if (group) group.push(grant)
    else groups.set(grant.client.name, [grant])
  }
  return [...groups].map(([name, grants]) => ({ name, grants }))
}

export function earlierGrants(grants: OAuthGrant[], client: { id: string; name: string }) {
  return grants.filter((g) => g.client.name === client.name && g.client.id !== client.id)
}
