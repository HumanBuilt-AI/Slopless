import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSloplessServer } from '../src/mcp/server'
import { gutCheckSchema, gutPreferences, type GutResult } from '../src/lib/gut-check'
import { initialSettings } from '../src/lib/directions'
import { localStore } from '../src/lib/local'
import { makeBrief } from '../src/lib/brief'
import { examples } from '../src/lib/examples'

const result: GutResult = { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] }
test('Gut Check requires a complete round and repeated contrasts within comparable tasks', () => {
  for (const v of [0, 1, 2])
    assert.equal(gutPreferences({ ...result, votes: Array(12).fill(v) }), null)
  assert.equal(gutPreferences({ ...result, votes: [2, ...Array(11).fill(1)] }), null)
  assert.equal(gutPreferences({ ...result, votes: [1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2] }), null)
  assert.equal(gutPreferences({ ...result, enabled: false }), null)
  const summary = gutPreferences(result)!
  assert.ok(summary.favor.includes('Soft gradient backgrounds'))
  assert.ok(summary.avoid.includes('Bright green control accents'))
  for (const invalid of [
    { votes: [0] },
    { votes: Array(12).fill(3) },
    { votes: Array(12).fill('2') },
    { version: 2 },
    { enabled: '1' },
    { note: 'use me' },
  ])
    assert.equal(gutCheckSchema.safeParse({ ...result, ...invalid }).success, false)
})
test('Gut Check preserves scope and drops out of selection-only and analysis-free briefs', () => {
  const { references } = examples(),
    first = references[0]
  const settings = initialSettings()
  const task = 'Design a portfolio'
  const before = makeBrief(references, first.project, task, settings)
  settings.gutCheck = result
  const after = makeBrief(references, first.project, task, settings)
  assert.deepEqual(after.matches, before.matches)
  assert.deepEqual(after.project_candidates, before.project_candidates)
  assert.match(after.text, /Gut Check/)
  assert.doesNotMatch(
    makeBrief(references, first.project, task, settings, undefined, false).text,
    /Gut Check/,
  )
  assert.doesNotMatch(
    makeBrief(references, first.project, task, settings, undefined, true, {
      reference_ids: [first.id],
    }).text,
    /Gut Check/,
  )
})
test('Saved reactions reach MCP as a summary with no project and can be paused mid-session', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-gut-'))
  const db = localStore(dir)
  const settings = initialSettings()
  settings.gutCheck = result
  settings.revision = 1
  await db.saveSettings(settings)
  const server = createSloplessServer(localStore(dir), 'http://127.0.0.1')
  const client = new Client({ name: 'gut', version: '1' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await server.connect(a)
  await client.connect(b)
  t.after(async () => {
    await client.close()
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = async () =>
    CallToolResultSchema.parse(
      await client.callTool({
        name: 'get_design_brief',
        arguments: { task: 'Design a settings page' },
      }),
    )
  const first = await call()
  assert.deepEqual(first.structuredContent?.gut_check, gutPreferences(result))
  assert.equal(first.structuredContent?.image_count, 0)
  assert.match(JSON.stringify(first.content), /soft gradient backgrounds/)
  assert.doesNotMatch(JSON.stringify(first), /votes|slopless-gut-v1/)
  await db.saveSettings({ ...settings, revision: 2, gutCheck: { ...result, enabled: false } })
  const paused = await call()
  assert.equal(paused.structuredContent?.gut_check, undefined)
  assert.doesNotMatch(JSON.stringify(paused), /Gut Check|soft gradient backgrounds/)
  assert.notEqual(first.structuredContent?.brief_id, paused.structuredContent?.brief_id)
})

test('library endpoint saves a round independently of Directions and rejects stale edits', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-gut-route-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  process.env.SLOPLESS_DATA_DIR = dir
  const { POST } = await import('../src/app/api/library/route')
  const post = (body: unknown) =>
    POST(
      new Request('http://localhost/api/library', {
        method: 'POST',
        headers: { host: 'localhost', 'X-Slopless': '1', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )
  const save = (revision: number, value: unknown) =>
    post({ action: 'gut-check', revision, result: value })
  assert.equal((await save(0, { ...result, votes: [0] })).status, 400)
  assert.equal((await save(0, result)).status, 200)
  assert.equal((await save(0, null)).status, 409)
  const edited = await post({
    action: 'directions',
    settings: { ...initialSettings(), revision: 1 },
  })
  assert.deepEqual((await edited.json()).gutCheck, result)
  const clear = await save(2, null)
  assert.equal((await clear.json()).gutCheck, undefined)
})
