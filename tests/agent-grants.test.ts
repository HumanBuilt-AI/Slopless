import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OAuthGrant } from '@supabase/supabase-js'
import { agentKind, agentLinks, connectedAgents } from '../src/app/agent-grants'

const grant = (id: string, name: string, day: number) =>
  ({
    client: { id, name },
    scopes: [],
    granted_at: `2026-12-${day}T10:00:00Z`,
  }) as unknown as OAuthGrant

test('the agent that pulled a brief last leads, across all of its sign-ins', () => {
  const grants = [
    grant('claude-new', 'Claude', 23),
    grant('claude-old', 'Claude', 20),
    grant('codex', 'Codex', 25),
  ]
  assert.deepEqual(
    connectedAgents(grants).map((a) => a.name),
    ['Codex', 'Claude'],
  )
  const used = { 'claude-old': '2026-12-22T10:00:00Z' }
  const [first, second] = connectedAgents(grants, used, {
    'claude-old': { at: '2026-12-22T10:00:00Z', project: 'Studio site' },
    // A sign-in that has since been revoked.
    gone: { at: '2026-12-28T10:00:00Z', project: 'Elsewhere' },
  })
  assert.equal(first.name, 'Claude')
  assert.equal(first.used, used['claude-old'])
  assert.equal(first.brief?.project, 'Studio site')
  assert.deepEqual(second, { name: 'Codex', used: undefined, brief: undefined })
})

test('only agents with a documented link open in their app', () => {
  assert.equal(agentKind('Claude Code (slopless_cloud)'), 'claude-code')
  assert.equal(agentKind('Google Antigravity'), 'antigravity')
  assert.equal(agentKind('Cursor'), undefined)
  const labels = (names: string[], prompt = 'Hi & bye') =>
    agentLinks(names, prompt).map((link) => link.label)
  assert.deepEqual(labels(['Codex', 'Cursor', 'Antigravity', 'Claude', 'Claude Code (a)']), [
    'Codex',
    'Claude',
    'Claude Code',
  ])
  assert.deepEqual(labels(['Claude Code (a)', 'Claude Code (b)']), ['Claude Code'])
  assert.equal(
    agentLinks(['Claude'], 'Hi & bye')[0].href,
    'claude://claude.ai/new?q=Hi%20%26%20bye',
  )
  // A cut-off request would ask for the wrong brief, so a long one can only be copied.
  assert.deepEqual(labels(['Claude Code', 'Claude'], 'a'.repeat(5001)), ['Claude'])
})
