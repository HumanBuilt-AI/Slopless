import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { historyRequest } from '../src/lib/creative-history'
import { issuePass, readPass } from '../src/lib/finished'
import { cloudHistory } from '../src/lib/history-cloud'
import { localStore } from '../src/lib/local'
import { createSloplessServer } from '../src/mcp/server'

const picture = (width = 40) =>
  sharp({ create: { width, height: 60, channels: 3, background: 'green' } })
    .png()
    .toBuffer()

test('an upload pass is signed, bound to its account and expires', (t) => {
  const piece = { task: 'Poster', project: '', note: '' }
  const pass = issuePass('owner', piece, 'secret')
  assert.equal(readPass(pass, 'secret').owner, 'owner')
  assert.throws(() => readPass(pass, 'other'), /not valid/)
  const forged = Buffer.from(JSON.stringify({ ...readPass(pass, 'secret'), owner: 'someone' }))
  assert.throws(
    () => readPass(forged.toString('base64url') + '.' + pass.split('.')[1], 'secret'),
    /not valid/,
  )
  assert.throws(() => readPass('nonsense', 'secret'), /not valid/)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 16 * 60_000 })
  assert.throws(() => readPass(pass, 'secret'), /expired/)
})

test('an agent saves one finished piece per pass', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-finished-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  process.env.SLOPLESS_DATA_DIR = dir
  t.after(() => delete process.env.SLOPLESS_DATA_DIR)
  const store = localStore()
  const history = store.history!
  const { POST } = await import('../src/app/api/finished/route')
  const server = createSloplessServer(store, 'http://127.0.0.1:3000')
  const client = new Client({ name: 'finished-test', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  t.after(async () => {
    await client.close()
    await server.close()
  })
  await server.connect(left)
  await client.connect(right)
  const ask = async (args: object) =>
    CallToolResultSchema.parse(
      await client.callTool({
        name: 'add_finished_piece',
        arguments: { task: 'Listening party post', ...args },
      }),
    )
  const send = (pass: string, body: Buffer, headers = {}) =>
    POST(
      new Request('http://127.0.0.1:3000/api/finished', {
        method: 'POST',
        headers: { host: '127.0.0.1:3000', 'x-upload-pass': pass, ...headers },
        body: new Uint8Array(body),
      }),
    )
  const passOf = (r: Awaited<ReturnType<typeof ask>>) =>
    (r.structuredContent as { headers: Record<string, string> }).headers['X-Upload-Pass']

  assert.ok((await ask({ project: 'Missing' })).isError)
  const made_from = { loop_id: 'aaaaaaaa-1111-4444-8888-000000000001', attempt: 1 }
  assert.ok((await ask({ made_from })).isError)

  const pass = passOf(await ask({ project: 'studio site', note: 'Real type' }))
  assert.deepEqual(await history.list(0), [])
  assert.equal((await send(pass, Buffer.from('not an image'))).status, 422)
  assert.equal((await send(pass, Buffer.alloc(5_000_000))).status, 413)
  assert.equal((await send(pass, await picture(), { origin: 'https://example.org' })).status, 403)
  assert.equal((await send(pass + 'x', await picture())).status, 403)
  const saved = await send(pass, await picture(3000))
  assert.equal(saved.status, 200)
  const { id } = await saved.json()
  assert.equal((await send(pass, await picture())).status, 409)

  const [entry, ...rest] = await history.list(0)
  assert.equal(rest.length, 0)
  assert.equal(entry.project, 'Studio site')
  assert.equal(entry.phase, 'finished')
  const session = (await history.get(id))!
  assert.equal(session.brief.note, 'Real type')
  const art = await sharp(Buffer.from((await history.image(id, 1))!, 'base64')).metadata()
  assert.deepEqual([art.format, art.width], ['webp', 2400])
  assert.deepEqual([entry.pick, entry.cover], [null, 1])
  // The gallery asks for a small copy. Opening a piece still gets the full one.
  const width = async (small?: boolean) => {
    const res = await historyRequest(history, { action: 'image', id, attempt: 1, small })
    return (await sharp(await (res as Response).arrayBuffer()).metadata()).width
  }
  assert.deepEqual([await width(true), await width()], [800, 2400])

  // A piece can point back to any saved image, and outlives it.
  const linked = passOf(await ask({ made_from: { loop_id: id, attempt: 1 } }))
  const { id: child } = await (await send(linked, await picture())).json()
  await historyRequest(history, { action: 'delete', id, version: 0 })
  assert.equal(await history.image(id, 1), null)
  assert.equal((await history.get(child))?.brief.parent?.loop_id, id)
})

test('a hosted piece is written to its owner and removed if its image fails', async (t) => {
  const calls: { method: string; url: URL; body: string }[] = []
  let artStatus = 201
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input)
    calls.push({ method: init?.method ?? 'GET', url, body: String(init?.body ?? '') })
    const art = url.pathname.endsWith('slo_creative_art')
    if (art && artStatus !== 201)
      return Response.json({ message: 'failed', code: 'XX000' }, { status: artStatus })
    return new Response(null, { status: init?.method === 'DELETE' ? 204 : 201 })
  })
  const history = cloudHistory('https://db.example.org', 'key', 'owner-id')
  const brief = { task: 'Post', project: '', created: 1, expires: 1 } as never
  const id = 'aaaaaaaa-1111-4444-8888-000000000002'
  assert.equal(await history.add(id, brief, 'abcd'), true)
  assert.deepEqual(
    calls.map((c) => JSON.parse(c.body).owner),
    ['owner-id', 'owner-id'],
  )
  artStatus = 500
  await assert.rejects(history.add(id, brief, 'abcd'), /unavailable/)
  const last = calls.at(-1)!
  assert.equal(last.method, 'DELETE')
  assert.equal(last.url.searchParams.get('owner'), 'eq.owner-id')
  assert.equal(last.url.searchParams.get('id'), 'eq.' + id)
})

test('hosted work names a cover for each session without loading artwork', async (t) => {
  const calls: URL[] = []
  const row = {
    project: '',
    task: 'Post',
    created: 1,
    phase: 'stopped',
    winner: null,
    choice: null,
  }
  const choice = { pick: 1, revisit: [], reason: '', cost: null }
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(input)
    calls.push(url)
    return Response.json(
      url.pathname.endsWith('slo_creative_art')
        ? ['a', 'b', 'c'].flatMap((id) => [2, 3, 1].map((attempt) => ({ id, attempt })))
        : [
            { ...row, id: 'a', winner: 2, choice },
            { ...row, id: 'b', winner: 2 },
            { ...row, id: 'c' },
            { ...row, id: 'd' },
          ],
    )
  })
  const list = await cloudHistory('https://db.example.org', 'key', 'owner-id').list(0)
  // Your pick, the agent's pick, the newest image, then nothing to show.
  assert.deepEqual(
    list.map((s) => s.cover),
    [1, 2, 3, null],
  )
  assert.ok(!('choice' in list[0]))
  const art = calls.find((url) => url.pathname.endsWith('slo_creative_art'))!
  assert.equal(art.searchParams.get('owner'), 'eq.owner-id')
  assert.equal(art.searchParams.get('select'), 'id,attempt')
})
