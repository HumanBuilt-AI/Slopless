import { studioEnabled } from '../src/lib/features'
import { ledger } from '../src/lib/spending'
import { simulateBudget } from './spending-fixture'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import sharp from 'sharp'
import { localStore } from '../src/lib/local'
import { createSloplessServer } from '../src/mcp/server'
import { tick } from '../src/mcp/worker'
import { read, save, status } from '../src/mcp/creative-loop'

async function fixture(t: TestContext, task = 'Make a botanical print') {
  simulateBudget(t)
  Object.assign(process.env, {
    SLOPLESS_IMAGE_USERS: 'local',
    SLOPLESS_AUTONOMOUS_USERS: 'local',
    SLOPLESS_CLAUDE_MODEL: 'claude-test',
    ANTHROPIC_API_KEY: 'mock',
    OPENAI_API_KEY: 'mock',
    SLOPLESS_OPENAI_ESTIMATE_USD: '0.10',
    SLOPLESS_CLAUDE_ESTIMATE_USD: '0.02',
  })
  delete process.env.VERCEL_ENV
  const dir = mkdtempSync(join(tmpdir(), 'slopless-director-'))
  const db = localStore(dir)
  const server = createSloplessServer(db, 'http://127.0.0.1')
  const [left, right] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'pilot', version: '1' })
  t.after(async () => {
    await client.close()
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await server.connect(left)
  await client.connect(right)
  async function tool(name: string, args: Record<string, unknown>, ok = true) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
    assert.equal(!result.isError, ok, JSON.stringify(result.content[0]))
    return result.structuredContent ?? {}
  }
  const selection = {
    project: 'Studio site',
    task,
    reference_ids: ['example-forma'],
  }
  const { brief_id } = await tool('get_design_brief', selection)
  const plan = {
    ...selection,
    brief_id,
    provider: 'openai',
    style_ids: selection.reference_ids,
    execution: 'autonomous',
    save_history: true,
    checkpoint: 'final',
    concepts: 2,
    refinements: 1,
    max_calls: 3,
  }
  const run = (changes: object = {}, ok = true) =>
    tool('start_creative_loop', { ...plan, ...changes }, ok)
  const start = async (changes: object = {}) => {
    const { preview_id } = await run(changes)
    const { loop_id } = await run({ ...changes, action: 'start', approved: true, preview_id })
    return String(loop_id)
  }
  const ref = (await db.list()).references.find((x) => x.id === 'example-forma')!
  const worker = () => ({
    owner: 'local',
    loops: localStore(dir).loops!,
    history: localStore(dir).history!,
    image: () => db.image(ref),
  })
  return { db, plan, tool, run, start, worker, dir, client }
}

const critique = {
  scores: {
    taste: 82,
    direction: 82,
    composition: 82,
    originality: 82,
    typography: null,
    craft: 82,
    specificity: 82,
  },
  observation: 'A thin pea vine curves around a stake.',
  preserve: 'Paper grain',
  change: 'Narrow the stake',
  hard_failures: [] as string[],
}
function answer(input: unknown, plan = false) {
  return Response.json({
    stop_reason: 'tool_use',
    usage: { input_tokens: 100, output_tokens: 50 },
    content: [{ type: 'tool_use', name: plan ? 'submit_concepts' : 'submit_review', input }],
  })
}
const concepts = [
  { name: 'Ink', prompt: 'Botanical linocut', rationale: 'Organic edges from the print' },
  {
    name: 'Dawn',
    ...(studioEnabled
      ? {
          composition: {
            headline: 'Georgia',
            supporting: 'Arial',
            anchor: 'bottom left',
            scale: 'bold',
            emphasis: 'headline',
          },
        }
      : {}),
    prompt: 'Documentary photograph',
    rationale: 'Natural light from the reference',
  },
]
test('free previews pin the opt-in plan, references and approval to a single run', async (t) => {
  const { run, db, tool, plan, worker } = await fixture(t)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    throw Error('Unexpected paid call')
  })
  for (const bad of [
    { save_history: false },
    { checkpoint: 'each' },
    { max_calls: 5 },
    { action: 'start', approved: true },
  ])
    await run(bad, false)
  const preview = await run()
  const approved = { action: 'start', approved: true, preview_id: preview.preview_id }
  assert.equal(preview.paid_calls, 0)
  const charges = preview.charges as Record<string, unknown>
  assert.equal(charges.claude_requests, 4)
  assert.equal(charges.image_estimate_usd, 0.3)
  assert.equal(charges.claude_estimate_usd, 0.08)
  await run({ ...approved, target: 85 }, false)
  await run({ ...approved, approved: false }, false)
  assert.deepEqual(await db.history!.list(0), [])
  const { loop_id, next } = await run(approved)
  assert.equal(next, null)
  await tool(
    'generate_artwork',
    { ...plan, loop_id, attempt: 1, approved: true, mode: 'generate', prompt: 'bypass' },
    false,
  )
  await tool('creative_loop_status', { stop_loop_id: loop_id })
  await run(approved, false)
  assert.equal(await tick(worker()), 'idle')
  assert.equal(calls, 0)
})
test('a separate worker plans, critiques actual WebPs, edits the best eligible source and saves the winner', async (t) => {
  const { start, worker, db, tool } = await fixture(t)
  const id = await start()
  let images = 0,
    claude = 0
  const bytes = await Promise.all(
    ['red', 'green', 'blue'].map((background) =>
      sharp({ create: { width: 16, height: 16, channels: 3, background } })
        .jpeg()
        .toBuffer(),
    ),
  )
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://api.anthropic.com/v1/messages') {
      claude++
      const body = JSON.parse(String(init.body))
      assert.equal(body.model, 'claude-test')
      const content = body.messages[0].content
      assert.equal(content[1].source.media_type, 'image/jpeg')
      if (claude === 1) return answer({ concepts }, true)
      assert.equal(content.at(-1).source.data, await db.history!.image(id, images))
      assert.equal(content.at(-1).source.media_type, 'image/webp')
      return answer({
        ...critique,
        hard_failures: images === 1 ? ['facts'] : [],
        scores: images === 3 ? { ...critique.scores, taste: 100 } : critique.scores,
      })
    }
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    const form = init.body as FormData
    const inputs = form.getAll('image[]') as File[]
    images++
    assert.equal(inputs.length, images === 3 ? 2 : 1)
    if (images === 3) {
      assert.equal(
        Buffer.from(await inputs[0].arrayBuffer()).toString('base64'),
        await db.history!.image(id, 2),
      )
      assert.match(String(form.get('prompt')), /Narrow the stake/)
    }
    return Response.json({ data: [{ b64_json: bytes[images - 1].toString('base64') }] })
  })
  assert.ok((await Promise.all([tick(worker()), tick(worker())])).includes('planned'))
  assert.equal(claude, 1)
  assert.ok((await Promise.all([tick(worker()), tick(worker())])).includes('generated'))
  assert.equal(images, 1)
  await tool('review_creative_round', { ...critique, attempt: 1, loop_id: id }, false)
  for (const step of ['reviewed', 'generated', 'reviewed', 'generated', 'reviewed', 'idle'])
    assert.equal(await tick(worker()), step)
  const final = await tool('creative_loop_status', {})
  assert.equal(final.phase, 'budget_reached')
  assert.equal(final.winner, 3)
  assert.equal(final.claude_requests, 4)
  assert.equal(claude, 4)
  assert.equal(images, 3)
  assert.ok(!JSON.stringify(final).includes('linocut'))
  const session = await db.history!.get(id)
  assert.equal(session?.events.length, 10)
  const designs = (await db.briefs())!
  if (studioEnabled) {
    assert.deepEqual(designs.map((d) => d.source?.attempt).sort(), [1, 2, 3])
    assert.ok(designs.every((d) => d.source?.id === id))
    for (const d of designs.filter((d) => d.source!.attempt >= 2)) {
      const saved = await db.brief(d.id)
      assert.equal(saved.portable?.studio?.layout.boards[0].lines[0].font, 'Georgia')
    }
  } else {
    assert.deepEqual(designs, [])
    assert.equal(session?.brief.studio, undefined)
  }
  assert.equal(session?.events.filter((e) => e.kind === 'request').at(-1)?.from, 2)
  assert.deepEqual(session?.events.filter((e) => e.kind === 'review').at(-1)?.claudeTokens, {
    input: 400,
    output: 200,
  })
})
test('changed images, malformed planning, abandoned requests and cancellation never trigger retries', async (t) => {
  const { start, worker, db } = await fixture(t)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    return answer({ concepts: [] }, true)
  })
  await start()
  const changed = await sharp({
    create: { width: 16, height: 16, channels: 3, background: 'blue' },
  })
    .jpeg()
    .toBuffer()
  assert.equal(await tick({ ...worker(), image: async () => changed }), 'interrupted')
  assert.equal(calls, 0)
  await start()
  assert.equal(await tick(worker()), 'interrupted')
  assert.equal(await tick(worker()), 'idle')
  assert.equal(calls, 1)
  await start()
  const row = (await read(db.loops!))!
  Object.assign(row.state.worker!, { pending: 'planning', calls: 1, since: Date.now() - 301000 })
  await save(db.loops!, row.revision, row.state)
  assert.equal(await tick(worker()), 'interrupted')
  assert.equal(calls, 1)
  const id = await start()
  t.mock.method(globalThis, 'fetch', async () => {
    await status(db.loops!, id)
    return answer({ concepts }, true)
  })
  assert.equal(await tick(worker()), 'superseded')
  assert.equal((await db.history!.get(id))?.phase, 'stopped')
  assert.equal(await tick(worker()), 'idle')
})

test('a disconnected client can leave the job to independent worker processes', async (t) => {
  const { db, dir, client, start } = await fixture(t)
  const id = await start({ concepts: 1, refinements: 1, target: 80, max_calls: 2 })
  await client.close()
  const mock = join(dir, 'fake-providers.mjs')
  writeFileSync(
    mock,
    `
    const {ledger}=await import('file://'+process.cwd()+'/src/lib/spending.ts')
    ledger.request=async (_,ticket)=>({state:'reserved',ticket,maximum:1,remaining:9999999})
    globalThis.fetch=async (url,init)=>{
      if(url==='https://api.openai.com/v1/images/edits'){
        const data=await init.body.get('image[]').arrayBuffer()
        return Response.json({data:[{b64_json:Buffer.from(data).toString('base64')}]})
      }
      if(url!=='https://api.anthropic.com/v1/messages')throw Error('Unexpected request')
      const name=JSON.parse(init.body).tool_choice.name
      const input=name==='submit_concepts'?{concepts:${JSON.stringify(concepts.slice(0, 1))}}:${JSON.stringify(critique)}
      return Response.json({stop_reason:'tool_use',usage:{input_tokens:1,output_tokens:1},content:[{type:'tool_use',name,input}]})
    }
  `,
  )
  for (const step of ['planned', 'generated', 'reviewed']) {
    const out = execFileSync(
      process.execPath,
      ['--import', 'tsx', '--import', mock, 'scripts/creative-worker.ts', '--once'],
      {
        env: {
          ...process.env,
          SLOPLESS_DATA_DIR: dir,
          NEXT_PUBLIC_SUPABASE_URL: '',
          SUPABASE_SECRET_KEY: '',
        },
        encoding: 'utf8',
        timeout: 20000,
      },
    )
    assert.match(out, new RegExp(step))
  }
  const saved = await db.history!.get(id)
  assert.equal(saved?.phase, 'target_met')
  assert.equal(saved?.winner, 1)
  assert.equal(saved?.events.filter((e) => e.kind === 'image').length, 1)
  assert.equal(saved?.events.find((e) => e.kind === 'plan')?.concepts[0].name, 'Ink')
})

test('hosted worker reads only its own approved storage path and account rows', async (t) => {
  const { cloudWorker } = await import('../src/lib/cloud')
  const owner = 'a71b6165-7bd7-4c3d-b752-38cb77522242'
  const id = 'fe999448-03d8-4230-b840-ef3171418c9d'
  const calls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (raw: RequestInfo | URL) => {
    const url = new URL(raw instanceof Request ? raw.url : String(raw))
    calls.push(url)
    if (url.pathname.includes('/storage/')) return new Response('jpeg')
    return Response.json([])
  })
  const store = cloudWorker('https://example.invalid', 'mock', owner)
  await store.loops.current()
  await store.history.get(id)
  await store.history.image(id, 1)
  await store.image(id)
  await assert.rejects(store.image('../another-account'))
  assert.equal(calls.length, 4)
  for (const url of calls.slice(0, 3)) assert.equal(url.searchParams.get('owner'), 'eq.' + owner)
  assert.ok(calls[3].pathname.endsWith('/slopless/' + owner + '/' + id + '.jpg'))
})

test('the first-party history route stops only the named autonomous session', async (t) => {
  const { dir, db, start, worker } = await fixture(t)
  const keys = [
    'SLOPLESS_DATA_DIR',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SLOPLESS_ORIGIN',
    'VERCEL',
  ] as const
  for (const k of keys) delete process.env[k]
  process.env.SLOPLESS_DATA_DIR = dir
  const { POST } = await import('../src/app/api/library/route')
  const id = await start()
  const stop = (session: string, firstParty = true) =>
    POST(
      new Request('http://127.0.0.1/api/library?history', {
        method: 'POST',
        headers: { host: '127.0.0.1', ...(firstParty ? { 'x-slopless': '1' } : {}) },
        body: JSON.stringify({ action: 'stop_autonomous', id: session }),
      }),
    )
  assert.equal((await stop(id, false)).status, 403)
  assert.equal((await stop('a71b6165-7bd7-4c3d-b752-38cb77522242')).status, 404)
  assert.equal((await db.history!.get(id))?.phase, 'ready')
  assert.equal((await stop(id)).status, 200)
  assert.equal((await db.history!.get(id))?.phase, 'stopped')
  assert.equal(await tick(worker()), 'idle')
})

test('queue delivery stays bound to the named run and a failed dispatch stops it', async (t) => {
  const { dispatch, advance } = await import('../src/mcp/dispatch')
  const { db, worker, start } = await fixture(t)
  const job = { owner: 'local', loop: await start() }
  const store = db.loops!
  await assert.rejects(
    dispatch(store, job, async () => {
      throw Error('offline')
    }),
    /Do not retry/,
  )
  assert.equal((await status(store)).phase, 'stopped')
  const next = await start()
  const work = (id: string) => tick(worker(), id)
  const publish = async () => assert.fail('stale delivery requeued')
  t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected provider call'))
  await advance(store, job, work, publish)
  assert.equal((await read(store))?.state.loop_id, next)
  assert.equal((await read(store))?.state.worker?.calls, 0)
})

test('hosted queue completes a one-image batch through Claude on Vercel after disconnect', async (t) => {
  const { advance, dispatch } = await import('../src/mcp/dispatch')
  const { db, worker, start, run, client } = await fixture(t)
  process.env.SLOPLESS_CLAUDE_MODEL = 'anthropic/claude-sonnet-4.6'
  process.env.VERCEL_OIDC_TOKEN = 'mock-identity'
  delete process.env.ANTHROPIC_API_KEY
  t.after(() => {
    delete process.env.VERCEL_OIDC_TOKEN
  })
  const plan = { concepts: 1, refinements: 0, max_calls: 1 }
  assert.match(JSON.stringify((await run(plan)).charges), /Vercel AI Gateway and Anthropic/)
  const job = { owner: 'local', loop: await start(plan) }
  await client.close()
  const dbWorker = worker()
  const work = (id: string) => tick(dbWorker, id)
  const sent = new Set<string>()
  const publish = async (message: typeof job, revision: string) => {
    assert.deepEqual(message, job)
    sent.add(revision)
  }
  let claude = 0,
    images = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://api.openai.com/v1/images/edits') {
      images++
      return Response.json({ data: [{ b64_json: (await dbWorker.image()).toString('base64') }] })
    }
    assert.equal(url, 'https://ai-gateway.vercel.sh/v1/messages')
    const headers = new Headers(init.headers)
    assert.equal(headers.get('authorization'), 'Bearer mock-identity')
    assert.equal(headers.has('x-api-key'), false)
    const body = JSON.parse(String(init.body))
    assert.deepEqual(body.providerOptions.gateway.only, ['anthropic'])
    assert.equal(body.model, process.env.SLOPLESS_CLAUDE_MODEL)
    claude++
    return claude === 1 ? answer({ concepts: concepts.slice(0, 1) }, true) : answer(critique)
  })
  const store = db.loops!
  await dispatch(store, job, publish)
  for (let i = 0; i < 4; i++) await advance(store, job, work, publish)
  assert.equal(sent.size, 3)
  assert.equal(images, 1)
  assert.equal(claude, 2)
  assert.equal((await status(store)).phase, 'budget_reached')
  assert.equal((await db.history!.get(job.loop))?.winner, 1)
})

test('a blocked preview cannot start now or after reconciliation, and the worker rechecks each request', async (t) => {
  const { run, db, worker, start } = await fixture(t)
  let locked = true
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests++
    throw Error('Never contact a provider')
  })
  t.mock.method(ledger, 'request', async (profiles: string[], ticket: string | null) => {
    if (!ticket) {
      assert.deepEqual(profiles.sort(), [
        'v1:claude-plan:claude-test',
        ...Array(3).fill('v1:claude-review:claude-test'),
        ...Array(3).fill('v1:openai-image:gpt-image-2'),
      ])
    }
    return locked
      ? { state: 'unreconciled' }
      : { state: 'available', maximum: 100, remaining: 1000 }
  })
  const preview = await run()
  assert.deepEqual(preview.spending, { limit_usd: 10, state: 'unreconciled' })
  const attempt = { action: 'start', approved: true, preview_id: preview.preview_id }
  await run(attempt, false)
  assert.equal(await read(db.loops!), null)
  locked = false
  await run(attempt, false)
  await start()
  locked = true
  assert.equal(await tick(worker()), 'interrupted')
  assert.equal(requests, 0)
})

test('one Gemini poster reserves both Claude stages and never falls back to OpenAI', async (t) => {
  process.env.GEMINI_API_KEY = 'fake'
  t.after(() => {
    delete process.env.GEMINI_API_KEY
    delete process.env.VERCEL_OIDC_TOKEN
  })
  const { worker, start, run, db } = await fixture(t)
  const model = 'anthropic/claude-sonnet-4.6'
  process.env.SLOPLESS_CLAUDE_MODEL = model
  process.env.VERCEL_OIDC_TOKEN = 'mock-identity'
  const plan = { provider: 'gemini', concepts: 1, max_calls: 1, refinements: 0 }
  const profiles = [
    'v1:claude-plan:' + model,
    'v1:gemini-image:gemini-nano-banana-3',
    'v1:claude-review:' + model,
  ]
  const holds = [3070000, 2170000, 3030000]
  let balance = 10_000_000 - 540_000
  let calls = 0
  const tickets = new Set<string>()
  t.mock.method(ledger, 'request', async (names: string[], ticket: string | null) => {
    if (!ticket) {
      if (names[0] === 'v1:openai-image:gpt-image-2') return { state: 'unbounded' }
      assert.deepEqual(names, [profiles[1], profiles[0], profiles[2]])
      return { state: 'available', maximum: 8270000, remaining: balance }
    }
    assert.deepEqual(names, [profiles[calls]])
    assert.equal(tickets.size, calls)
    tickets.add(ticket)
    const maximum = holds[calls]
    balance -= maximum
    return { state: 'reserved', ticket, maximum, remaining: balance }
  })
  const w = worker()
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const step = calls++
    assert.equal(tickets.size, calls)
    assert.equal(init.redirect, 'error')
    const body = JSON.parse(String(init.body))
    if (step === 1) {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
      assert.equal(body.model, 'gemini-nano-banana-3')
      assert.equal(body.store, false)
      assert.deepEqual(
        body.input.map((p: { type: string }) => p.type),
        ['text', 'image'],
      )
      assert.equal(body.tools, undefined)
      const data = (await w.image()).toString('base64')
      return Response.json({
        steps: [{ type: 'model_output', content: [{ type: 'image', data }] }],
      })
    }
    assert.equal(url, 'https://ai-gateway.vercel.sh/v1/messages')
    assert.deepEqual(body.providerOptions.gateway, { only: ['anthropic'] })
    assert.equal(body.model, model)
    assert.equal(body.max_tokens, step === 0 ? 4096 : 1500)
    return step === 0 ? answer({ concepts: concepts.slice(0, 1) }, true) : answer(critique)
  })
  const preview = await run(plan)
  assert.deepEqual(preview.spending, {
    state: 'available',
    maximum_usd: 8.27,
    remaining_usd: 9.46,
    limit_usd: 10,
  })
  assert.equal(tickets.size, 0)
  assert.equal(calls, 0)
  await run(
    {
      ...plan,
      provider: 'openai',
      action: 'start',
      approved: true,
      preview_id: preview.preview_id,
    },
    false,
  )
  const loop = await start(plan)
  for (const phase of ['planned', 'generated', 'reviewed', 'idle'])
    assert.equal(await tick(w, loop), phase)
  assert.equal(calls, 3)
  assert.equal(balance, 1190000)
  assert.equal((await db.history!.get(loop))?.brief.provider, 'gemini')
})

for (const provider of ['gemini', 'openai'] as const) {
  test('Gemini directs ' + provider + ' images and records its own usage', async (t) => {
    process.env.GEMINI_API_KEY = 'fake-google'
    process.env.SLOPLESS_GEMINI_DIRECTOR_ESTIMATE_USD = '0.01'
    t.after(() => {
      delete process.env.GEMINI_API_KEY
      delete process.env.SLOPLESS_GEMINI_DIRECTOR_ESTIMATE_USD
      delete process.env.SLOPLESS_DIRECTOR_PROVIDER
    })
    const { run, start, worker, db } = await fixture(t)
    const plan = {
      provider,
      director_provider: 'gemini',
      concepts: 1,
      refinements: 0,
      max_calls: 1,
    }
    const model = 'gemini-3.6-flash'
    const imageProfile =
      provider === 'gemini' ? 'v1:gemini-image:gemini-nano-banana-3' : 'v1:openai-image:gpt-image-2'
    const names = ['v1:gemini-plan:' + model, imageProfile, 'v1:gemini-review:' + model]
    const reservations: string[] = []
    t.mock.method(ledger, 'request', async (profiles: string[], ticket: string | null) => {
      if (!ticket) return { state: 'available', maximum: 500000, remaining: 9000000 }
      reservations.push(...profiles)
      return { state: 'reserved', ticket, maximum: 100000, remaining: 8000000 }
    })
    const w = worker()
    const calls: string[] = []
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      const i = calls.length
      calls.push(url)
      assert.deepEqual(reservations, names.slice(0, i + 1))
      if (i === 1) {
        const data = (await w.image()).toString('base64')
        if (provider === 'openai') {
          assert.equal(url, 'https://api.openai.com/v1/images/edits')
          return Response.json({ data: [{ b64_json: data }] })
        }
        assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
        return Response.json({
          steps: [{ type: 'model_output', content: [{ type: 'image', data }] }],
        })
      }
      assert.equal(
        url,
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      )
      assert.equal(init.redirect, 'error')
      assert.equal(new Headers(init.headers).get('x-goog-api-key'), 'fake-google')
      const { generationConfig: c, contents } = JSON.parse(String(init.body))
      assert.equal(c.maxOutputTokens, i === 0 ? 4096 : 1500)
      assert.equal(c.candidateCount, 1)
      assert.equal(c.responseMimeType, 'application/json')
      assert.ok(c.responseJsonSchema.properties[i === 0 ? 'concepts' : 'scores'])
      assert.equal(contents[0].parts[1].inlineData.mimeType, 'image/jpeg')
      if (i === 2) assert.equal(contents[0].parts.at(-1).inlineData.mimeType, 'image/webp')
      const text = JSON.stringify(i === 0 ? { concepts: concepts.slice(0, 1) } : critique)
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: 'discard', thought: true }, { text }] },
          },
        ],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, thoughtsTokenCount: 5 },
      })
    })
    const preview = await run(plan)
    const charges = preview.charges as Record<string, unknown>
    assert.equal(charges.model, model)
    assert.equal(charges.director_requests, 2)
    assert.equal(charges.director_estimate_usd, 0.02)
    assert.equal(charges.claude_requests, undefined)
    assert.match(String(charges.sharing), /Google receives the saved brief/)
    await run(
      {
        ...plan,
        action: 'start',
        approved: true,
        director_provider: 'claude',
        preview_id: preview.preview_id,
      },
      false,
    )
    await run({ ...plan, execution: 'agent' }, false)
    assert.equal(calls.length, 0)
    process.env.SLOPLESS_DIRECTOR_PROVIDER = 'gemini'
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.SLOPLESS_CLAUDE_MODEL
    const loop = await start({ ...plan, director_provider: undefined })
    process.env.SLOPLESS_DIRECTOR_PROVIDER = 'claude'
    for (const phase of ['planned', 'generated', 'reviewed', 'idle'])
      assert.equal(await tick(w, loop), phase)
    assert.deepEqual(reservations, names)
    const final = await status(db.loops!)
    assert.ok('director_provider' in final)
    assert.equal(final.director_provider, 'gemini')
    assert.deepEqual(final.director_tokens, { input: 200, output: 110 })
    assert.equal('claude_model' in final, false)
    const saved = await db.history!.get(loop)
    assert.equal(saved?.brief.autonomous?.director_provider, 'gemini')
    assert.deepEqual(saved?.events.find((e) => e.kind === 'review')?.directorTokens, {
      input: 200,
      output: 110,
    })
  })
}

test('Gemini accepts a complete plan with a longer rationale and total-only input accounting', async (t) => {
  process.env.GEMINI_API_KEY = 'mock'
  const { start, worker, db } = await fixture(t)
  t.after(() => {
    delete process.env.GEMINI_API_KEY
  })
  const loop = await start({
    provider: 'gemini',
    director_provider: 'gemini',
    concepts: 1,
    refinements: 0,
    max_calls: 1,
  })
  const plan = { name: 'A'.repeat(24), rationale: 'B'.repeat(314), prompt: 'C'.repeat(668) }
  const text = JSON.stringify({ concepts: [plan] })
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls++
    const { generationConfig } = JSON.parse(String(init.body))
    assert.deepEqual(
      generationConfig.responseJsonSchema.properties.concepts.items.properties.rationale,
      { type: 'string' },
    )
    return Response.json({
      candidates: [
        { finishReason: 'STOP', content: { parts: [{ text, thoughtSignature: 'opaque' }] } },
      ],
      usageMetadata: { candidatesTokenCount: 259, thoughtsTokenCount: 574, totalTokenCount: 3711 },
    })
  })
  assert.equal(await tick(worker(), loop), 'planned')
  assert.equal(calls, 1)
  assert.deepEqual((await db.history!.get(loop))?.events, [
    {
      kind: 'plan',
      attempt: 0,
      concepts: [plan],
      directorTokens: { input: 2878, output: 833 },
    },
  ])
})

test('invalid Gemini usage and oversized text stop before generation without a retry', async (t) => {
  process.env.GEMINI_API_KEY = 'mock'
  const { start, worker } = await fixture(t)
  t.after(() => {
    delete process.env.GEMINI_API_KEY
  })
  const valid = { candidatesTokenCount: 50, totalTokenCount: 150 }
  const cases = [
    { usage: { candidatesTokenCount: 50 } },
    { usage: { ...valid, totalTokenCount: 49 } },
    { usage: { ...valid, promptTokenCount: 99 } },
    { usage: { ...valid, toolUsePromptTokenCount: 1 } },
    { usage: valid, rationale: 'A'.repeat(601) },
    { usage: valid, prompt: 'A'.repeat(1201) },
  ]
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    const { usage, ...fields } = cases[calls++]
    const text = JSON.stringify({ concepts: [{ ...concepts[0], ...fields }] })
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }],
      usageMetadata: usage,
    })
  })
  for (const [index] of cases.entries()) {
    const loop = await start({
      provider: 'gemini',
      director_provider: 'gemini',
      concepts: 1,
      refinements: 0,
      max_calls: 1,
    })
    assert.equal(await tick(worker(), loop), 'interrupted')
    assert.equal(await tick(worker(), loop), 'idle')
    assert.equal(calls, index + 1)
  }
})

test('missing credentials or invalid Gemini output never triggers a Claude retry', async (t) => {
  delete process.env.GEMINI_API_KEY
  const { run, worker, start } = await fixture(t)
  const plan = { director_provider: 'gemini' }
  await run(plan, false)
  process.env.GEMINI_API_KEY = 'mock'
  t.after(() => {
    delete process.env.GEMINI_API_KEY
  })
  const loop = await start(plan)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls++
    assert.match(url, /googleapis.com/)
    return Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] })
  })
  assert.equal(await tick(worker(), loop), 'interrupted')
  assert.equal(await tick(worker(), loop), 'idle')
  assert.equal(calls, 1)
})

test('the director reviews the delivered artwork and refines from the retained source', async (t) => {
  const { db, start, worker } = await fixture(t, 'Poster saying “Spring sale”')
  const id = await start({ concepts: 1, refinements: 1, max_calls: 2, target: 100 })
  const data = await sharp({
    create: { width: 512, height: 512, channels: 3, background: 'white' },
  })
    .jpeg()
    .toBuffer()
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    count++
    if (url.includes('openai.com')) {
      if (!studioEnabled)
        assert.doesNotMatch(
          String((init.body as FormData).get('prompt')),
          /Generate only the background artwork/,
        )
      if (count === 4)
        assert.equal(
          Buffer.from(
            await (init.body as FormData)
              .getAll('image[]')
              .map((x) => x as File)[0]
              .arrayBuffer(),
          ).toString('base64'),
          await db.history!.image(id, 1),
        )
      return Response.json({ data: [{ b64_json: data.toString('base64') }] })
    }
    if (count === 1) return answer({ concepts: [concepts[0]] }, true)
    const body = JSON.parse(String(init.body))
    const submitted = body.messages[0].content.at(-1).source.data
    const source = await db.history!.image(id, 1)
    if (!studioEnabled) {
      assert.doesNotMatch(body.system, /Studio composition proof|Studio mode/)
      assert.equal(submitted, source)
    } else {
      assert.match(body.system, /Studio composition proof/)
      assert.notEqual(submitted, source)
    }
    return answer({
      ...critique,
      ...(studioEnabled ? { composition: concepts[1].composition } : {}),
      scores: { ...critique.scores, typography: 76 },
    })
  })
  for (const stage of ['planned', 'generated', 'reviewed', 'generated'])
    assert.equal(await tick(worker()), stage)
  assert.equal(count, 4)
  if (!studioEnabled) {
    assert.deepEqual(await db.briefs(), [])
    assert.ok(await db.history!.image(id, 2))
    return
  }
  const d = (await db.briefs())!.find((x) => x.source?.attempt === 2)!
  assert.equal((await db.brief(d.id)).portable?.studio?.layout.boards[0].lines[0].font, 'Georgia')
})
