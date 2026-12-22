import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createSloplessServer } from '../src/mcp/server'
import type { Store } from '../src/lib/store'

test('MCP identifies Slopless and exposes directory titles for all five tools', async (t) => {
  const site = 'https://slopless.humanbuiltai.work'
  const server = createSloplessServer({ kind: 'hosted' } as Store, site)
  const client = new Client({ name: 'branding-test', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  t.after(async () => {
    await client.close()
    await server.close()
  })
  await server.connect(left)
  await client.connect(right)
  const info = client.getServerVersion()
  assert.equal(info?.name, 'slopless')
  assert.equal(info.title, 'Slopless')
  assert.equal(info.websiteUrl, site)
  assert.equal(info.icons?.[0].src, site + '/icon.svg')
  assert.match(info.description ?? '', /HumanBuilt AI.*design references.*design brief/)

  const { tools } = await client.listTools()
  assert.equal(tools.length, 5)
  for (const tool of tools) {
    assert.ok(tool.title?.trim(), tool.name)
    assert.equal(tool.annotations?.title, tool.title, tool.name)
    assert.equal(tool.annotations?.readOnlyHint, tool.name !== 'add_reference')
    assert.equal(tool.annotations?.openWorldHint, false)
    if (tool.name === 'add_reference') assert.equal(tool.annotations?.destructiveHint, false)
  }
})
