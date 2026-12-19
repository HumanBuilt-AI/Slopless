import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { initialSettings } from '../src/lib/directions'
import { localStore } from '../src/lib/local'
import { POST } from '../src/app/mcp/route'

const args = { project: 'Studio site', task: 'Design an architecture portfolio' }

test('Codex sees the same brief and JPEGs through stdio and stateless HTTP', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-codex-'))
  const client = new Client({ name: 'codex-mcp-client', version: '0.178.0' })
  const previous = process.env.SLOPLESS_DATA_DIR
  process.env.SLOPLESS_DATA_DIR = dir
  t.after(async () => {
    if (previous === undefined) delete process.env.SLOPLESS_DATA_DIR
    else process.env.SLOPLESS_DATA_DIR = previous
    await client.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const store = localStore(dir)
  const token = store.key!('create')
  await store.saveSettings({
    ...initialSettings(),
    revision: 1,
    gutCheck: { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] },
  })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/mcp/stdio.ts'],
      env: { SLOPLESS_DATA_DIR: dir },
    }),
  )
  // Each POST has its own server, without a preceding initialize handshake.
  async function http(agent: string, extra = {}, meta = {}) {
    const response = await POST(
      new Request('http://localhost/mcp', {
        method: 'POST',
        headers: {
          host: 'localhost',
          authorization: 'Bearer ' + token,
          'user-agent': agent,
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'get_design_brief', arguments: { ...args, ...extra }, _meta: meta },
        }),
      }),
    )
    assert.equal(response.status, 200)
    return CallToolResultSchema.parse((await response.json()).result)
  }

  const standard = await http('claude-code/2')
  assert.ok(standard.structuredContent?.gut_check)
  assert.ok(standard.content.length > 2)
  const agent = 'codex-mcp-client/0.178.0-alpha.5'
  for (const result of [
    CallToolResultSchema.parse(
      await client.callTool({ name: 'get_design_brief', arguments: args }),
    ),
    await http(agent),
    await http('proxy', {}, { 'x-codex-turn-metadata': '{}' }),
  ]) {
    // In direct tool mode, Codex consumes structuredContent instead of the content array.
    assert.equal(result.structuredContent, undefined)
    const [brief, ...images] = result.content
    assert.ok(brief.type === 'text')
    assert.deepEqual(JSON.parse(brief.text), standard.structuredContent)
    assert.deepEqual(images, standard.content.slice(1))
    assert.ok(images.every((image) => image.type === 'image' && image.mimeType === 'image/jpeg'))
  }
  const plain = await http(agent, { include_images: false })
  assert.equal(plain.structuredContent?.brief_id, standard.structuredContent.brief_id)
  assert.equal(plain.structuredContent?.image_count, 0)
  assert.equal(plain.content.length, 1)
  const empty = await http(agent, { project: undefined })
  assert.equal(empty.structuredContent?.image_count, 0)
  assert.equal(empty.content.length, 1)
})
