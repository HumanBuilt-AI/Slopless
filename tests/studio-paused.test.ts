import { reserve } from '../src/mcp/creative-loop'
import assert from 'node:assert/strict'
import test from 'node:test'
import { studioEnabled } from '../src/lib/features'
import { topics } from '../src/lib/helper-knowledge'
import { POST } from '../src/app/api/studio-edit/route'

test(
  'paused Studio rejects requests before reading a preview and directs people to MCP',
  { skip: studioEnabled },
  async () => {
    const request = new Request('https://example.org/api/studio-edit', {
      method: 'POST',
      body: 'unused',
    })
    const response = await POST(request)
    assert.equal(response.status, 404)
    assert.equal(request.bodyUsed, false)
    assert.ok(!topics.some((t) => t.id === 'studio'))
    assert.match(topics.find((t) => t.id === 'generate-artwork')!.text, /MCP/)
  },
)

test(
  'a legacy background-only approval cannot spend another call on a full design',
  { skip: studioEnabled },
  async () => {
    const plan = {
      loop_id: crypto.randomUUID(),
      brief_id: 'a'.repeat(64),
      style_ids: ['ref'],
      provider: 'openai' as const,
    }
    const state = {
      ...plan,
      saved: true,
      concepts: 1,
      refinements: 0,
      max_calls: 1,
      target: 80,
      checkpoint: 'each',
      expires: Date.now() + 60000,
      used: 0,
      phase: 'ready',
      ranking: [],
    }
    const db = {
      current: async () => ({ state, revision: crypto.randomUUID() }),
      swap: async () => assert.fail('must not reserve a paid attempt'),
    }
    await assert.rejects(
      reserve(db, { ...plan, attempt: 1, confirmed_now: true, project: 'Poster' }),
      /Artwork output changed/,
    )
  },
)
