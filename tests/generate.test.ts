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
test('both providers accept selected references and return MCP images', async () => {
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
    prompt: 'A pea shoot',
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
  const image = result.content[1]
  assert.ok(image.type === 'image')
  assert.equal((await sharp(Buffer.from(image.data, 'base64')).metadata()).format, 'webp')
})
