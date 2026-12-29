import type { OAuthGrant } from '@supabase/supabase-js'

export type AgentGroup = { name: string; grants: OAuthGrant[] }
// When each client last made a request, by client ID. Sign-ins without one may predate tracking.
export type AgentUse = Record<string, string>
// The latest brief each client pulled, by client ID. The project is missing when the brief named
// none or the project has since been deleted.
export type AgentBrief = { at: string; project?: string }
export type AgentBriefs = Record<string, AgentBrief>
// A connection key an agent uses in place of a sign-in. The key itself is never stored.
export type AgentKey = {
  id: string
  name: string
  created: string
  last_used: string | null
  last_brief: string | null
  brief_project: string | null
}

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

export type ConnectedAgent = { name: string; used?: string; brief?: AgentBrief }

// One entry per agent. The one that pulled a brief last leads, then the most recently active.
export function connectedAgents(
  grants: OAuthGrant[],
  used: AgentUse = {},
  briefs: AgentBriefs = {},
  keys: AgentKey[] = [],
): ConnectedAgent[] {
  // A key counts as one more connection for the agent it was made for.
  const stand = keys.map(({ id, name, created }) => ({
    client: { id: 'key:' + id, name, uri: '', logo_uri: '' },
    scopes: [],
    granted_at: created,
  }))
  used = { ...used }
  briefs = { ...briefs }
  for (const key of keys) {
    if (key.last_used) used['key:' + key.id] = key.last_used
    if (key.last_brief)
      briefs['key:' + key.id] = { at: key.last_brief, project: key.brief_project ?? undefined }
  }
  const time = (at?: string) => (at && Date.parse(at)) || 0
  return groupGrants([...grants, ...stand], used)
    .map(({ name, grants }) => {
      const ids = grants.map((g) => g.client.id)
      return {
        name,
        used: ids
          .map((id) => used[id])
          .filter(Boolean)
          .sort((a, b) => time(b) - time(a))[0],
        brief: ids
          .map((id) => briefs[id])
          .filter(Boolean)
          .sort((a, b) => time(b.at) - time(a.at))[0],
      }
    })
    .sort((a, b) => time(b.brief?.at) - time(a.brief?.at))
}

export type AgentKind = 'antigravity' | 'codex' | 'claude-code' | 'claude'
// Agents choose their own names, such as “Claude Code (slopless_cloud)”.
export function agentKind(name: string): AgentKind | undefined {
  if (/antigravity/i.test(name)) return 'antigravity'
  if (/codex/i.test(name)) return 'codex'
  if (/claude code/i.test(name)) return 'claude-code'
  if (/claude/i.test(name)) return 'claude'
}

// Links that open a new chat on this computer with the text typed in. Nothing is sent until the
// person sends it. The lengths are the documented limits, past which text would be cut off.
// https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link
// https://code.claude.com/docs/en/deep-links
// https://learn.chatgpt.com/docs/reference/commands
const apps: Partial<Record<AgentKind, { label: string; url: string; limit: number }>> = {
  claude: { label: 'Claude', url: 'claude://claude.ai/new?q=', limit: 14_000 },
  'claude-code': { label: 'Claude Code', url: 'claude-cli://open?q=', limit: 5_000 },
  codex: { label: 'Codex', url: 'codex://threads/new?prompt=', limit: 14_000 },
}
export function agentLinks(names: string[], prompt: string) {
  const kinds = new Set(names.map(agentKind))
  return [...kinds].flatMap((kind) => {
    const app = kind && apps[kind]
    return app && prompt.length <= app.limit
      ? [{ kind, label: app.label, href: app.url + encodeURIComponent(prompt) }]
      : []
  })
}
