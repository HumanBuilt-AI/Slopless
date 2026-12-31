import { studioEnabled } from '../src/lib/features'
import { simulateBudget } from './spending-fixture'
import { historyRequest } from '../src/lib/creative-history'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { examples } from '../src/lib/examples'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localStore } from '../src/lib/local'
import { createSloplessServer } from '../src/mcp/server'
import { generate, providers } from '../src/mcp/generate'

test('generation is opt-in per owner and provider', () => {
  process.env.SLOPLESS_IMAGE_USERS = 'owner'
  process.env.GEMINI_API_KEY = 'fake'
  delete process.env.OPENAI_API_KEY
  assert.deepEqual(providers('other'), [])
  assert.deepEqual(providers('owner'), ['gemini'])
})
test('both providers accept selected references and return MCP images', async (t) => {
  simulateBudget(t)
  const data = (
    await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } })
      .jpeg()
      .toBuffer()
  ).toString('base64')
  for (const provider of ['gemini', 'openai'] as const) {
    const result = await generate(provider, 'A felt owl', [data], async (_, init) => {
      if (provider === 'gemini') {
        const body = JSON.parse(String(init?.body))
        assert.equal(body.input[1].data, data)
        return Response.json({
          steps: [{ type: 'model_output', content: [{ type: 'image', data }] }],
        })
      }
      assert.ok(init?.body instanceof FormData)
      assert.equal(init.body.getAll('image[]').length, 1)
      return Response.json({ data: [{ b64_json: data }] })
    })
    assert.equal(result.image.mimeType, 'image/webp')
  }
  await assert.rejects(
    generate('gemini', 'owl', [data], async () => new Response('secret', { status: 429 })),
    /HTTP 429/,
  )
})

test('MCP exposes paid artwork only to enabled users and checks the brief before sending', async (t) => {
  process.env.SLOPLESS_IMAGE_USERS = 'owner'
  process.env.OPENAI_API_KEY = 'fake'
  delete process.env.GEMINI_API_KEY
  const budget = simulateBudget(t)
  const dir = mkdtempSync(join(tmpdir(), 'slopless-artwork-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = localStore(dir)
  const library = examples()
  const jpeg = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'green' } })
    .jpeg()
    .toBuffer()
  library.references[0].example = undefined
  const connect = async (generationOwner: string, guest = false) => {
    const server = createSloplessServer(
      {
        ...db,
        kind: 'hosted',
        generationOwner,
        guest,
        list: async () => library,
        image: async () => jpeg,
      },
      'https://example.org',
    )
    const [left, right] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 'artwork-test', version: '1' })
    t.after(async () => {
      await client.close()
      await server.close()
    })
    await server.connect(left)
    await client.connect(right)
    return client
  }
  const artwork = async (client: Client) =>
    (await client.listTools()).tools.find((tool) => tool.name === 'generate_artwork')
  assert.equal(await artwork(await connect('other')), undefined)
  assert.equal(await artwork(await connect('owner', true)), undefined)
  const client = await connect('owner')
  assert.equal((await artwork(client))?.annotations?.readOnlyHint, false)
  if (!studioEnabled) {
    const tools = (await client.listTools()).tools
    for (const name of ['generate_artwork', 'start_creative_loop', 'review_creative_round']) {
      const tool = tools.find((t) => t.name === name)!
      assert.ok(tool)
      assert.doesNotMatch(JSON.stringify(tool), /Studio|background-only/i)
      assert.ok(!('composition' in (tool.inputSchema.properties ?? {})))
    }
  }
  const selection = {
    task: 'Make a botanical print',
    expected_library: 'hosted',
    project: 'Studio site',
    reference_ids: ['example-forma'],
  }
  const brief = CallToolResultSchema.parse(
    await client.callTool({ name: 'get_design_brief', arguments: selection }),
  )
  assert.ok(!brief.isError, JSON.stringify(brief.content[0]))
  assert.ok(brief.structuredContent?.brief_id)
  const request = {
    ...selection,
    brief_id: brief.structuredContent.brief_id,
    style_ids: selection.reference_ids,
    provider: 'openai',
    approved: true,
    prompt: 'A pea shoot poster with the words “Spring sale”',
    mode: 'generate',
  }
  const call = async (changes: object) =>
    CallToolResultSchema.parse(
      await client.callTool({ name: 'generate_artwork', arguments: { ...request, ...changes } }),
    )
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls++
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    assert.ok(init.body instanceof FormData)
    assert.equal(init.body.getAll('image[]').length, 1)
    if (!studioEnabled) {
      const prompt = String(init.body.get('prompt'))
      assert.ok(prompt.includes(request.prompt))
      assert.doesNotMatch(prompt, /Generate only the background artwork|reserved for Studio/)
    }
    return Response.json({ data: [{ b64_json: jpeg.toString('base64') }] })
  })
  for (const invalid of [
    { approved: false },
    { approved: undefined },
    { task: 'changed' },
    { style_ids: ['example-offset'] },
    { style_ids: ['example-forma', 'example-forma'] },
    { provider: 'gemini' },
    { expected_library: 'local' },
  ]) {
    assert.ok((await call(invalid)).isError)
  }
  assert.equal(calls, 0)
  const result = await call({})
  assert.equal(calls, 1)
  assert.ok(!result.isError)
  // Direct images use the daily count, so a locked budget can't stop them.
  assert.equal(budget.mock.callCount(), 0)
  const image = result.content[1]
  assert.ok(image.type === 'image')
  assert.equal((await sharp(Buffer.from(image.data, 'base64')).metadata()).format, 'webp')

  const tool = async (name: string, args: Record<string, unknown>, ok = true) => {
    const r = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
    assert.equal(!r.isError, ok, JSON.stringify(r.content[0]))
    return r.structuredContent ?? {}
  }
  const plan = {
    ...selection,
    brief_id: request.brief_id,
    style_ids: request.style_ids,
    provider: 'openai',
    concepts: 2,
    refinements: 2,
    max_calls: 3,
  }
  const start = { ...plan, action: 'start', approved: true }
  const preview = await tool('start_creative_loop', plan)
  assert.equal(preview.preview, true)
  assert.equal(preview.maximum_attempts, 3)
  assert.equal(preview.available_refinements, 1)
  assert.equal(await db.loops!.current(), null)
  await tool('start_creative_loop', { ...start, approved: false }, false)
  await tool('start_creative_loop', { ...start, style_ids: ['example-offset'] }, false)
  await tool('start_creative_loop', { ...start, max_calls: 1 }, false)
  const history = db.history!
  await tool('start_creative_loop', { ...plan, save_history: true })
  assert.deepEqual(await history.list(0), [])
  const { loop_id } = await tool('start_creative_loop', { ...start, save_history: true })
  assert.equal(typeof loop_id, 'string')
  await tool('start_creative_loop', start, false)
  const step = { loop_id, attempt: 1, confirmed_now: true }
  assert.ok((await call({})).isError)
  assert.ok((await call({ ...step, confirmed_now: false })).isError)
  assert.ok((await call({ ...step, attempt: 2 })).isError)
  assert.equal(calls, 1)
  const pair = await Promise.all([call(step), call(step)])
  assert.equal(pair.filter((r) => !r.isError).length, 1)
  assert.equal(calls, 2)
  const generated = (await db.briefs())!
  if (studioEnabled) {
    assert.equal(generated.length, 1)
    assert.deepEqual(generated[0].source, { id: loop_id, attempt: 1 })
  } else {
    assert.deepEqual(generated, [])
    assert.ok(await history.image(String(loop_id), 1))
  }
  const fresh = await connect('owner')
  const resumed = CallToolResultSchema.parse(
    await fresh.callTool({ name: 'creative_loop_status', arguments: {} }),
  )
  assert.equal(resumed.structuredContent?.phase, 'review')
  assert.equal(resumed.structuredContent?.loop_id, loop_id)
  assert.ok((await call({ ...step, attempt: 2 })).isError)
  const review = {
    loop_id,
    attempt: 1,
    scores: {
      taste: 98,
      direction: 98,
      composition: 98,
      originality: 98,
      typography: null,
      craft: 98,
      specificity: 98,
    },
    hard_failures: ['facts'],
    observation: 'Incorrect date',
    preserve: 'Rough edges',
    change: 'Correct date',
  }
  const first = await tool('review_creative_round', review)
  assert.equal(first.winner, null)
  await tool('review_creative_round', review, false)
  assert.ok(!(await call({ ...step, attempt: 2 })).isError)
  const second = await tool('review_creative_round', {
    ...review,
    attempt: 2,
    hard_failures: [],
    scores: { ...review.scores, taste: 50 },
  })
  assert.equal(second.winner, 2)
  assert.equal((second.next as { refine_from: number }).refine_from, 2)
  assert.ok(!(await call({ ...step, attempt: 3 })).isError)
  const end = await tool('review_creative_round', { ...review, attempt: 3 })
  assert.equal(end.phase, 'budget_reached')
  assert.equal(end.winner, 2)
  assert.equal(end.remaining, 0)
  assert.ok((await call({ ...step, attempt: 4 })).isError)
  assert.equal(calls, 4)
  const saved = await history.get(String(loop_id))
  assert.ok(saved)
  assert.equal(saved.brief.task, selection.task)
  assert.equal(saved.brief.references[0].id, selection.reference_ids[0])
  assert.equal(saved.winner, 2)
  assert.equal(saved.events.length, 9)
  assert.equal(saved.events.filter((e) => e.kind === 'request').at(-1)?.from, 2)
  assert.equal(saved.events.find((e) => e.kind === 'review')?.preserve, 'Rough edges')
  const art = await history.image(saved.id, 1)
  assert.ok(art)
  assert.equal((await sharp(Buffer.from(art, 'base64')).metadata()).format, 'webp')
  assert.ok(!JSON.stringify(saved).includes(art))
  const choose = {
    action: 'save',
    id: saved.id,
    version: saved.version,
    choice: { pick: 2, reason: 'Clearer', revisit: [1], cost: 0.13 },
  }
  await assert.rejects(
    historyRequest(history, { ...choose, choice: { ...choose.choice, pick: 10 } }),
    /saved image/,
  )
  await historyRequest(history, choose)
  await assert.rejects(historyRequest(history, choose), /changed/)
  const next = await tool('start_creative_loop', { ...start, concepts: 1, checkpoint: 'final' })
  assert.ok(!(await call({ loop_id: next.loop_id, attempt: 1 })).isError)
  const early = await tool('review_creative_round', {
    ...review,
    loop_id: next.loop_id,
    hard_failures: [],
  })
  assert.equal(early.phase, 'target_met')
  assert.equal(early.used, 1)
  assert.ok(!JSON.stringify(await db.loops!.current()).includes('Rough edges'))
  assert.equal((await history.list(0)).length, 1)
  assert.equal((await history.get(saved.id))?.choice?.pick, 2)
  assert.equal(await localStore(join(dir, 'other')).history!.get(saved.id), null)
  assert.equal((await db.briefs())!.length, studioEnabled ? 3 : 0)
  const branch_from = { loop_id: saved.id, attempt: 1 }
  await tool('start_creative_loop', { ...start, branch_from }, false)
  await tool(
    'start_creative_loop',
    { ...start, save_history: true, branch_from: { ...branch_from, attempt: 9 } },
    false,
  )
  const last = await tool('start_creative_loop', { ...start, save_history: true, branch_from })
  assert.deepEqual((await history.get(String(last.loop_id)))?.brief.parent, branch_from)
  await assert.rejects(
    historyRequest(history, { action: 'delete', id: last.loop_id, version: 0 }),
    /Finish or stop/,
  )
  await historyRequest(history, { action: 'delete', id: saved.id, version: saved.version + 1 })
  assert.equal(await history.image(saved.id, 1), null)
  assert.equal(await history.get(saved.id), null)
  assert.ok(await history.get(String(last.loop_id)))
  await tool('creative_loop_status', { stop_loop_id: loop_id }, false)
  assert.equal(
    (await tool('creative_loop_status', { stop_loop_id: last.loop_id })).phase,
    'stopped',
  )
  assert.ok((await call({ ...step, loop_id: last.loop_id })).isError)
  const expiring = await tool('start_creative_loop', start)
  const clock = t.mock.method(Date, 'now', () => Date.parse(String(expiring.expires)) + 1)
  assert.equal((await tool('creative_loop_status', {})).phase, 'expired')
  assert.ok((await call({ ...step, loop_id: expiring.loop_id })).isError)
  assert.equal(calls, 5)
  const direct = await call({ save_history: true })
  assert.ok(!direct.isError)
  const designs = (await db.briefs())!
  assert.equal(calls, 6)
  if (studioEnabled) {
    assert.equal(designs.length, 4)
    const standalone = designs.find((d) => d.source?.id !== loop_id)!
    assert.ok(await history.image(standalone.source!.id, 1))
  } else {
    assert.deepEqual(designs, [])
    assert.equal(direct.content.length, 2)
    const info = direct.content[0]
    assert.ok(info.type === 'text')
    const details = JSON.parse(info.text)
    assert.equal(details.studio, undefined)
    assert.equal(details.work.project, selection.project)
    assert.equal(details.work.attempt, 1)
    const original = direct.content[1]
    assert.ok(original.type === 'image')
    assert.equal(await history.image(details.work.id, 1), original.data)
  }
  const outage = studioEnabled
    ? t.mock.method(history as Required<typeof history>, 'publish', async () => {
        throw Error('Studio offline')
      })
    : t.mock.method(history, 'add', async () => {
        throw Error('Work offline')
      })
  const recovered = await call({ save_history: true })
  assert.ok(!recovered.isError)
  assert.match(
    JSON.stringify(recovered.content[0]),
    studioEnabled ? /Background saved in Work/ : /Work save failed.*Do not regenerate/,
  )
  assert.equal(recovered.content[1].type, 'image')
  assert.equal(calls, 7)
  outage.mock.restore()
  const interrupted = await tool('start_creative_loop', start)
  clock.mock.restore()
  t.mock.method(globalThis, 'fetch', async () => new Response('denied', { status: 429 }))
  assert.ok((await call({ ...step, loop_id: interrupted.loop_id })).isError)
  const after = await tool('creative_loop_status', {})
  assert.equal(after.phase, 'interrupted')
  assert.equal(after.used, 1)
  assert.equal(after.remaining, 0)
})
