import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createSloplessServer } from '../src/mcp/server'
import type { Store } from '../src/lib/store'

test('MCP initialization identifies Slopless and credits its developer', async (t) => {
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
})
