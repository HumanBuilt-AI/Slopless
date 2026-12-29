import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  allowance,
  imagesLeft,
  ledger,
  preflight,
  reserveSpend,
  takeImage,
} from '../src/lib/spending'
import { generate } from '../src/mcp/generate'
import { askDirector } from '../src/mcp/director'
import { describeSaved } from '../src/lib/images'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

test('an unresolved balance prevents every provider path, including the guide and vision', async (t) => {
  for (const key of [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SLOPLESS_ORIGIN',
    'VERCEL',
    'VERCEL_ENV',
  ])
    delete process.env[key]
  process.env.OPENAI_API_KEY = 'fake'
  const dir = mkdtempSync(join(tmpdir(), 'slopless-spend-'))
  process.env.SLOPLESS_DATA_DIR = dir
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const profiles: string[] = []
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    throw Error('Provider should never be contacted')
  })
  t.mock.method(console, 'error', () => {})
  t.mock.method(ledger, 'request', async (names: string[]) => {
    profiles.push(...names)
    return { state: 'unreconciled' }
  })
  for (const provider of ['gemini', 'openai'] as const)
    await assert.rejects(generate(provider, 'test', ['test']), /unreconciled/)
  for (const model of ['claude-test', 'anthropic/claude-test', 'gemini-3.6-flash']) {
    await assert.rejects(askDirector(model, 'test', [], { kind: 'plan', count: 1 }), /unreconciled/)
    await assert.rejects(
      askDirector(model, 'test', [], { kind: 'review', image: 'test', prompt: 'test' }),
      /unreconciled/,
    )
  }
  await assert.rejects(describeSaved(Buffer.from('test')), /unreconciled/)
  const { POST } = await import('../src/app/api/helper/route')
  const response = await POST(
    new Request('http://127.0.0.1/api/helper', {
      method: 'POST',
      headers: { host: '127.0.0.1', 'x-slopless': '1' },
      body: JSON.stringify({ messages: [{ role: 'user', text: 'What is MCP?' }], answered: 0 }),
    }),
  )
  assert.equal(response.headers.get('x-helper'), 'guide')
  assert.equal(profiles.length, 10)
  assert.equal(calls, 0)
})

test('only one matching positive reservation can authorize a request, never estimates, previews or ambiguous replies', async (t) => {
  delete process.env.VERCEL_ENV
  delete process.env.SUPABASE_SECRET_KEY
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.invalid'
  process.env.SLOPLESS_OPENAI_ESTIMATE_USD = '0.001'
  const profile = 'v1:openai-image:gpt-image-2'
  let calls = 0
  let reply: unknown
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    calls++
    assert.equal(input.href, 'https://fixture.invalid/rest/v1/rpc/slo_ai_spending')
    assert.equal(init.redirect, 'error')
    const { ticket, profiles } = JSON.parse(String(init.body))
    assert.deepEqual(profiles, [profile])
    if (reply === 'timeout') throw Error('Lost response')
    return Response.json(
      reply === 'ok' ? { state: 'reserved', ticket, maximum: 1, remaining: 0 } : reply,
    )
  })
  await assert.rejects(reserveSpend(profile))
  process.env.SUPABASE_SECRET_KEY = 'mock'
  process.env.VERCEL_ENV = 'preview'
  await assert.rejects(reserveSpend(profile))
  assert.equal(calls, 0)
  delete process.env.VERCEL_ENV
  const bad = [
    'timeout',
    null,
    { state: 'reserved' },
    { state: 'reserved', ticket: randomUUID(), maximum: 1, remaining: 0 },
    { state: 'available', maximum: 1, remaining: 10 },
    { state: 'insufficient' },
    { state: 'paused' },
    { state: 'unbounded' },
    { state: 'duplicate' },
  ]
  for (reply of bad) await assert.rejects(reserveSpend(profile))
  assert.equal(calls, bad.length)
  reply = { state: 'available', maximum: 1, remaining: 1 }
  assert.deepEqual(await preflight([profile]), {
    limit_usd: 10,
    state: 'available',
    maximum_usd: 0.000001,
    remaining_usd: 0.000001,
  })
  reply = 'ok'
  await reserveSpend(profile)
})

test('direct images stop at the daily count and whenever it cannot be read', async (t) => {
  let left: number | null = null
  t.mock.method(allowance, 'request', async () => left)
  await assert.rejects(takeImage(), /could not be read/)
  assert.deepEqual(await imagesLeft(1), { state: 'unavailable' })
  left = -1
  await assert.rejects(takeImage(), /left today/)
  left = 2
  assert.equal((await imagesLeft(2)).state, 'available')
  assert.deepEqual(await imagesLeft(3), { state: 'daily_limit', images_left_today: 2 })
  left = 0
  await takeImage()
})

test('the daily count comes only from the production database', async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.invalid'
  process.env.SUPABASE_SECRET_KEY = 'mock'
  process.env.VERCEL_ENV = 'preview'
  let reply: unknown = 5
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    calls++
    assert.equal(input.href, 'https://fixture.invalid/rest/v1/rpc/slo_image_allowance')
    assert.deepEqual(JSON.parse(String(init.body)), { take: true })
    return reply === 404 ? new Response('{}', { status: 404 }) : Response.json(reply)
  })
  assert.equal(await allowance.request(true), null)
  assert.equal(calls, 0)
  delete process.env.VERCEL_ENV
  assert.equal(await allowance.request(true), 5)
  for (reply of [404, null, '5', -2, 1.5, { left: 5 }])
    assert.equal(await allowance.request(true), null)
})
