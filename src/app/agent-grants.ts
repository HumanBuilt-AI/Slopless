import type { OAuthGrant } from '@supabase/supabase-js'

export type AgentGroup = { name: string; grants: OAuthGrant[] }

// Agents register a new OAuth client each time they sign in, so one agent can hold several grants.
// Supabase does not say which are still in use, so they are grouped by name and never dropped.
export function groupGrants(grants: OAuthGrant[]): AgentGroup[] {
  const groups = new Map<string, OAuthGrant[]>()
  const time = (grant: OAuthGrant) => Date.parse(grant.granted_at) || 0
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
