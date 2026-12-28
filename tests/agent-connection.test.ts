import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import sharp from 'sharp'
import { createSloplessServer } from '../src/mcp/server'

const site = 'https://example.invalid'
const auth = 'https://auth.invalid'
const user = { id: '10000000-0000-4000-8000-000000000001', email: 'alex@example.invalid' }
const token =
  'test.' +
  Buffer.from(
    JSON.stringify({ sub: user.id, iss: auth + '/auth/v1', client_id: 'agent' }),
  ).toString('base64url') +
  '.sig'
process.env.SLOPLESS_ORIGIN = site
process.env.NEXT_PUBLIC_SUPABASE_URL = auth
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test'
delete process.env.VERCEL_ENV

const request = () =>
  new Request(site + '/mcp', {
    method: 'POST',
    headers: { host: 'example.invalid', authorization: 'Bearer ' + token },
  })
const problem = (status: number, code: string) =>
  Response.json({ code: status, error_code: code, msg: 'test' }, { status })

test('only a rejected token asks an agent to sign in again', async (t) => {
  const { access, failure } = await import('../src/lib/server')
  const logs: string[] = []
  t.mock.method(console, 'warn', (...parts: unknown[]) => logs.push(parts.join(' ')))
  let replies: (() => Response)[] = []
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    return (replies.length > 1 ? replies.shift()! : replies[0])()
  })
  async function connect(...next: (() => Response)[]) {
    replies = next
    calls = 0
    try {
      await access(request(), true)
      return { status: 200, calls }
    } catch (e) {
      const { status, headers } = failure(e, request())
      return {
        status,
        calls,
        signIn: headers.has('www-authenticate'),
        retry: headers.get('retry-after'),
      }
    }
  }
  const offline = () => {
    throw new TypeError('fetch failed')
  }
  for (const reply of [
    () => problem(429, 'over_request_rate_limit'),
    () => problem(500, 'unexpected_failure'),
    () => new Response('Bad gateway', { status: 502 }),
    offline,
  ])
    assert.deepEqual(await connect(reply), { status: 503, calls: 2, signIn: false, retry: '2' })
  // One hiccup is retried without the agent noticing.
  assert.deepEqual(await connect(offline, () => Response.json(user)), { status: 200, calls: 2 })
  for (const reply of [
    () => problem(403, 'bad_jwt'),
    () => problem(403, 'session_not_found'),
    () => problem(401, 'no_authorization'),
  ])
    assert.deepEqual(await connect(reply), { status: 401, calls: 1, signIn: true, retry: null })
  assert.equal(logs.length, 7)
  assert.ok(logs.every((line) => !line.includes(token) && !line.includes(user.id)))
})

test('hosted briefs carry private image links and record use', async (t) => {
  const { cloudStore } = await import('../src/lib/cloud')
  const id = '20000000-0000-4000-8000-000000000002'
  const jpeg = await sharp({
    create: { width: 60, height: 40, channels: 3, background: '#b4532a' },
  })
    .jpeg()
    .toBuffer()
  const meta = {
    title: 'logo',
    note: '',
    source: '',
    tags: [],
    starred: false,
    description: '',
    width: 60,
    height: 40,
    colors: [],
    method: 'local',
  }
  let signing = true
  const calls: string[] = []
  const pulled: (string | null)[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    const { pathname } = new URL(req.url)
    calls.push(req.method + ' ' + pathname)
    if (pathname === '/auth/v1/user') return Response.json(user)
    if (pathname === '/rest/v1/slo_projects') return Response.json([{ name: 'Shop' }])
    if (pathname === '/rest/v1/slo_refs')
      return Response.json([{ id, project: 'Shop', meta, created: '2026-12-25T10:00:00Z' }])
    if (pathname === '/rest/v1/slo_directions') return Response.json([])
    if (pathname === '/rest/v1/rpc/slo_agent_used') return new Response(null, { status: 204 })
    if (pathname === '/rest/v1/rpc/slo_agent_brief') {
      pulled.push((await req.json()).for_project)
      return new Response(null, { status: 204 })
    }
    if (pathname === '/storage/v1/object/sign/slopless') {
      if (!signing) return Response.json({ message: 'unavailable' }, { status: 500 })
      const { expiresIn, paths } = await req.json()
      assert.equal(expiresIn, 3600)
      assert.deepEqual(paths, [user.id + '/' + id + '.jpg'])
      return Response.json([
        {
          path: paths[0],
          error: null,
          signedURL: '/object/sign/slopless/' + paths[0] + '?token=t',
        },
      ])
    }
    if (pathname.endsWith(id + '.jpg')) return new Response(new Uint8Array(jpeg))
    throw Error('Unexpected request ' + pathname)
  })
  const store = await cloudStore(auth, 'sb_publishable_test', token, true)
  await store.markUsed!()
  assert.ok(calls.includes('POST /rest/v1/rpc/slo_agent_used'))

  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '1' })
  await createSloplessServer(store, site).connect(b)
  await client.connect(a)
  t.after(() => client.close())
  const brief = async (extra = {}) =>
    CallToolResultSchema.parse(
      await client.callTool({
        name: 'get_design_brief',
        arguments: { task: 'Design a poster', project: 'Shop', ...extra },
      }),
    )
  const link = auth + '/storage/v1/object/sign/slopless/' + user.id + '/' + id + '.jpg?token=t'
  const full = await brief()
  // The name as the library has it, however the agent typed it. Other tools pull no brief.
  await brief({ project: 'shop', include_images: false })
  await brief({ project: undefined })
  await client.callTool({ name: 'list_library', arguments: {} })
  assert.deepEqual(pulled, ['Shop', 'Shop', null])
  assert.ok(full.content[0].type === 'text' && full.content[0].text.includes(link))
  assert.ok(String(full.structuredContent!.brief_text).includes(link))
  assert.equal(full.structuredContent!.image_count, 1)

  const textOnly = await brief({ include_images: false })
  assert.ok(!JSON.stringify(textOnly).includes('token='))
  signing = false
  const unsigned = await brief()
  assert.equal(unsigned.structuredContent!.image_count, 1)
  assert.equal(unsigned.structuredContent!.brief_id, full.structuredContent!.brief_id)
  assert.ok(!JSON.stringify(unsigned).includes('Image files'))
})
