import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSloplessServer } from '../src/mcp/server'
import {
  addGutChanges,
  examplesOf,
  gutCheckSchema,
  gutPreferences,
  gutRunning,
  type GutResult,
  type GutRunning,
} from '../src/lib/gut-check'
import { deck } from '../src/lib/gut-deck'
import { currentSettings, initialSettings } from '../src/lib/directions'
import { randomPair } from '../src/lib/gut-pairs'
import { photos } from '../src/lib/gut-photos'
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

// Stable card IDs make this fixture independent of randomized presentation.
function round(votes: Record<number, number> = {}): Extract<GutResult, { version: 2 }> {
  const singles = deck.slice(0, 24).map(({ id }) => ({ id, vote: votes[id] ?? 1 }))
  const pairs = deck
    .slice(24, 36)
    .filter((c) => c.id < c.partner)
    .map(({ id, partner }) => ({ id, other: partner, vote: votes[id] ?? 1 }))
  return { version: 2, enabled: true, answers: [...singles, ...pairs] }
}

test('A contrast round requires complete, unique matched cards and accepts only votes', () => {
  const valid = round()
  assert.deepEqual(gutCheckSchema.parse(valid), valid)
  const { answers } = valid
  const replace = (i: number, fields: object) => answers.with(i, { ...answers[i], ...fields })
  for (const invalid of [
    answers.slice(1),
    [...answers, { id: 37, vote: 0 }],
    replace(0, { id: 0 }),
    replace(0, { id: 121 }),
    replace(0, { id: 2 }),
    replace(0, { id: 37 }),
    replace(0, { id: 26 }),
    replace(0, { vote: 1.5 }),
    replace(0, { vote: 3 }),
    replace(0, { trait: 'fake' }),
    replace(24, { other: 37 }),
    replace(24, { other: undefined }),
    replace(24, { id: 1, other: 2 }),
  ])
    assert.equal(gutCheckSchema.safeParse({ ...valid, answers: invalid }).success, false)
})

test('Matched ratings and follow-up choices corroborate or cancel regardless of display order', () => {
  assert.equal(gutPreferences(round()), null)
  assert.equal(gutPreferences(round({ 7: 2 })), null)
  assert.equal(gutPreferences(round({ 25: 2 })), null)
  assert.equal(gutPreferences(round({ 7: 2, 8: 0, 25: 0 })), null)
  assert.equal(gutPreferences(round({ 3: 2, 4: 0, 21: 0, 22: 2 })), null)
  const light = round({ 7: 2, 25: 2 })
  const expected = { favor: ['Light backgrounds'], avoid: ['Dark backgrounds'] }
  assert.deepEqual(gutPreferences(light), expected)
  light.answers[24] = { id: 26, other: 25, vote: 0 }
  light.answers.reverse()
  assert.deepEqual(gutPreferences(gutCheckSchema.parse(light)), expected)
  assert.equal(gutPreferences({ ...light, enabled: false }), null)
})

test('Quality comparisons can reinforce usability without recommending design flaws', () => {
  assert.equal(gutPreferences(round({ 15: 0, 16: 2, 17: 0, 18: 2, 19: 0, 20: 2 })), null)
  assert.deepEqual(gutPreferences(round({ 15: 2, 16: 0, 17: 2, 18: 0, 19: 2, 20: 0 })), {
    favor: [],
    avoid: [],
    usability: ['Descriptive action labels', 'Consistent typography', 'One primary action'],
  })
})

test('MCP text and structured briefs combine saved contrasts with project notes and direction', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-contrast-'))
  const db = localStore(dir)
  const settings = initialSettings()
  settings.revision = 1
  settings.gutCheck = round({ 3: 0, 4: 2, 15: 2, 16: 0, 17: 0, 18: 2 })
  const first = (await db.list()).references[0]
  first.note = 'Use the full-width portfolio photograph.'
  await db.update(first)
  const direction = settings.directions[0]
  direction.prefer = 'Use the studio typeface'
  direction.avoid = 'Decorative outlines'
  direction.decisions = ['Keep the existing wordmark']
  await db.saveSettings(settings)
  const client = new Client({ name: 'gut-contrast', version: '2' })
  t.after(async () => {
    await client.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/mcp/stdio.ts'],
      env: { SLOPLESS_DATA_DIR: dir },
    }),
  )
  const call = async (extra: Record<string, unknown> = {}) => {
    const response = CallToolResultSchema.parse(
      await client.callTool({
        name: 'get_design_brief',
        arguments: {
          task: 'Design a portfolio',
          project: first.project,
          include_images: false,
          ...extra,
        },
      }),
    )
    assert.ok(!response.isError)
    const [content, ...images] = response.content
    assert.ok(content.type === 'text')
    const data = response.structuredContent!
    assert.equal(data.brief_text, content.text)
    assert.equal(data.image_count, images.length)
    assert.ok(images.every((image) => image.type === 'image'))
    assert.doesNotMatch(JSON.stringify(data), /"answers"|"vote"|"other"|Clashing fonts/i)
    return data
  }
  const data = await call({ include_images: true })
  assert.ok(Number(data.image_count) > 0)
  assert.deepEqual(data.gut_check, {
    favor: ['Compact layouts'],
    avoid: ['Generous spacing'],
    usability: ['Descriptive action labels'],
  })
  assert.equal(data.direction_prefer, direction.prefer)
  assert.equal(data.direction_avoid, direction.avoid)
  assert.deepEqual(data.approved_decisions, direction.decisions)
  const text = String(data.brief_text)
  assert.match(
    text,
    /Favor compact layouts.*Use less of generous spacing.*descriptive action labels/,
  )
  assert.match(String(data.priority), /reference notes before applying optional preferences/)
  for (const line of [
    first.note,
    direction.prefer,
    direction.avoid,
    direction.decisions[0],
    String(data.priority),
  ])
    assert.ok(text.includes(line), line)
  assert.ok(Array.isArray(data.checks) && data.checks.length)
  for (const check of data.checks) assert.ok(text.includes(check.advice) && !('when' in check))
  const exact = { reference_ids: [first.id] }
  assert.deepEqual((await call({ ...exact, reference_mode: 'prefer' })).gut_check, data.gut_check)
  for (const scoped of [await call(exact), await call({ include_analysis: false })]) {
    assert.equal(scoped.gut_check, undefined)
    assert.doesNotMatch(String(scoped.brief_text), /Gut Check|compact layouts/i)
  }
  await db.saveSettings({
    ...settings,
    revision: 2,
    gutCheck: { ...settings.gutCheck, enabled: false },
  })
  const paused = await call()
  assert.equal(paused.gut_check, undefined)
  assert.deepEqual(paused.references, data.references)
  assert.notEqual(paused.brief_id, data.brief_id)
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
  const updated = round({ 3: 0, 4: 2 })
  assert.deepEqual((await (await save(2, updated)).json()).gutCheck, updated)
  const clear = await save(3, null)
  assert.equal((await clear.json()).gutCheck, undefined)
})

test('A running tally needs a clear lead, follows recent taste and keeps earlier rounds', () => {
  const tally = (scores: GutRunning['scores']): GutRunning => ({
    version: 3,
    enabled: true,
    count: 9,
    scores,
  })
  assert.equal(gutPreferences(tally({ tone: [1, 0] })), null)
  assert.equal(gutPreferences(tally({ tone: [11, 9] })), null)
  // A lead this small in this many votes is likely to be chance.
  assert.equal(gutPreferences(tally({ tone: [8, 14] })), null)
  assert.equal(gutPreferences(tally({ labels: [0, 6] })), null)
  assert.deepEqual(gutPreferences(tally({ tone: [1, 5], labels: [3, 0] })), {
    favor: ['Dark backgrounds'],
    avoid: ['Light backgrounds'],
    usability: ['Descriptive action labels'],
  })
  assert.equal(gutPreferences({ ...tally({ tone: [5, 0] }), enabled: false }), null)

  let changed = tally({ tone: [40, 0] })
  for (let i = 0; i < 40; i++)
    changed = addGutChanges(changed, { count: 1, scores: { tone: [0, 1] } })
  assert.deepEqual(gutPreferences(changed)?.favor, ['Dark backgrounds'])
  assert.ok(gutCheckSchema.safeParse(changed).success)
  // Undoing a vote that was already saved never leaves a negative tally.
  assert.deepEqual(
    addGutChanges(undefined, { count: -1, scores: { tone: [-2, 0] } }).scores.tone,
    [0, 0],
  )

  const contrast = round({ 7: 2, 25: 2, 15: 2, 16: 0 })
  assert.deepEqual(gutPreferences(gutRunning(contrast)), gutPreferences(contrast))
  assert.equal(gutRunning(contrast).count, 30)
  assert.equal(gutRunning({ ...contrast, enabled: false }).enabled, false)
  assert.deepEqual(gutPreferences(gutRunning(result))?.favor, [
    'Rounded panels',
    'Soft gradient backgrounds',
  ])
})

test('What Gut Check learns belongs to the default direction', () => {
  const { references } = examples()
  const settings = initialSettings()
  settings.gutCheck = result
  settings.directions.push({ id: 'other', name: 'Editorial', prefer: '', avoid: '', picks: [] })
  const brief = (name?: string) => makeBrief(references, '', 'Design a portfolio', settings, name)
  assert.ok(brief().gut)
  assert.ok(brief('Master').gut)
  assert.equal(brief('Editorial').gut, null)
  settings.defaultId = 'other'
  assert.ok(brief('Editorial').gut)
  assert.equal(brief('Master').gut, null)
})

test('votes add up on the server without a revision and survive edits made elsewhere', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-gut-add-'))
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
  const add = (changes: unknown) => post({ action: 'gut-add', changes })
  assert.equal((await add({ count: 1, scores: { nope: [1, 0] } })).status, 400)
  const before = await (await add({ count: 5, scores: { tone: [2, 0] } })).json()
  const start = before.gutCheck.count
  const settings = { ...before, gutCheck: undefined }
  settings.directions[0].prefer = 'Big type'
  assert.equal((await post({ action: 'directions', settings })).status, 200)
  const saved = await (await add({ count: 5, scores: { tone: [1, 0], shape: [0, 2] } })).json()
  assert.equal(saved.gutCheck.count, start + 5)
  assert.deepEqual(saved.gutCheck.scores.tone, [3, 0])
  assert.deepEqual(saved.gutCheck.scores.shape, [0, 2])
  assert.equal(saved.directions[0].prefer, 'Big type')

  const pair = randomPair('tone', [])
  const example = { pair, side: 0 as const }
  const real = {
    photo: photos.find((p) => p.traits.tone === 0)!.id,
    axis: 'tone',
    side: 0,
  } as const
  const shown = await (
    await add({ count: 2, scores: { tone: [2, 0] }, examples: [example, real] })
  ).json()
  assert.deepEqual(shown.gutEvidence, [example, real])
  // A real image that Gut Check drops later is skipped, and the others still show.
  assert.deepEqual(examplesOf('Light backgrounds', [example, { ...real, photo: 'gone' }, real]), [
    example,
    real,
  ])
  // An editor opened earlier leaves the evidence out. Saving it must not clear the designs.
  const edited = { ...shown, gutEvidence: undefined }
  const kept = await (await post({ action: 'directions', settings: edited })).json()
  assert.deepEqual(kept.gutEvidence, [example, real])
  const cleared = await (
    await post({ action: 'gut-check', revision: kept.revision, result: null })
  ).json()
  assert.equal(cleared.gutEvidence, undefined)
  // Evidence this version cannot read is ignored, never a locked library.
  const strange = { ...initialSettings(), gutEvidence: [{ photo: 'new-kind' }] }
  assert.equal(currentSettings(strange, examples()).gutEvidence, undefined)
})
