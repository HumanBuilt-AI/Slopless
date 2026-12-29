import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import sharp from 'sharp'
import { initialSettings } from '../src/lib/directions'
import { localStore } from '../src/lib/local'
import { demoImage, ticket } from '../src/lib/store'

test('stdio shares live library changes, scoped images and single-use uploads with the app', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-stdio-'))
  const client = new Client({ name: 'slopless-stdio-test', version: '1.0' })
  t.after(async () => {
    await client.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const db = localStore(dir)
  const project = 'Studio test'
  await db.addProject(project)
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/mcp/stdio.ts'],
      env: { SLOPLESS_DATA_DIR: dir },
    }),
  )
  const call = async (name: string, args: Record<string, string | boolean> = {}) => {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
    const [first, ...rest] = result.content
    assert.ok(first?.type === 'text')
    assert.ok(!result.isError, first.text)
    return { text: first.text, rest, structured: result.structuredContent }
  }
  assert.ok((await client.listPrompts()).prompts.some((p) => p.name === 'slopless'))
  const task = 'Design a portfolio homepage'
  const brief = (args: Record<string, string | boolean> = {}) =>
    call('get_design_brief', { project, task, ...args })
  const empty = await brief()
  assert.match(empty.text, /No matching references/)
  assert.match(empty.text, /review_design/)
  const inspect = async (evidence: unknown[]) =>
    CallToolResultSchema.parse(
      await client.callTool({
        name: 'review_design',
        arguments: { task, revision: 'before', evidence },
      }),
    )
  const partial = await inspect([
    { id: 'phone', status: 'unavailable', observation: 'Only a wide screenshot' },
  ])
  assert.equal(partial.structuredContent?.status, 'incomplete')
  assert.ok(
    (await inspect([{ id: 'ghost', status: 'pass', observation: 'Unknown check' }])).isError,
  )

  // Simulate saving through another process while the MCP client stays connected.
  const sample = (await db.list()).references.find((r) => r.example === 'forma')
  assert.ok(sample)
  const note = 'Keep the wordmark above the fold.'
  await db.create(
    {
      ...sample,
      id: 'custom',
      title: 'Studio reference',
      example: undefined,
      method: 'local',
      note,
    },
    await demoImage('forma'),
  )
  const settings = initialSettings()
  settings.revision++
  settings.directions.push({
    id: 'print',
    name: 'Print',
    prefer: 'Strong contrast',
    avoid: '',
    picks: [{ id: 'custom', focus: ['Typography'] }],
  })
  await db.saveSettings(settings)
  const listing = await call('list_library')
  assert.match(listing.text, /Studio test/)
  assert.match(listing.text, /Print/)

  const full = await brief({ direction: 'Print' })
  assert.match(full.text, /Borrow Typography/)
  assert.match(full.text, /Observation —/)
  assert.match(full.text, /Palette —/)
  assert.deepEqual(full.structured?.references, [{ id: 'custom', title: 'Studio reference' }])
  const used = [{ id: 'custom', influence: 'Set the wordmark above the photograph.' }]
  const report = (overrides: Record<string, unknown> = {}) =>
    client
      .callTool({
        name: 'report_reference_usage',
        arguments: {
          task,
          project,
          direction: 'Print',
          brief_id: full.structured?.brief_id,
          used,
          ...overrides,
        },
      })
      .then((r) => CallToolResultSchema.parse(r))
  const receipt = await report()
  assert.deepEqual(receipt.structuredContent?.used, [{ ...used[0], title: 'Studio reference' }])
  assert.ok(!JSON.stringify(receipt).includes(note))
  for (const invalid of [
    { used: [...used, ...used] },
    { used: [{ id: sample.id, influence: 'Wrong project' }] },
    { used: [{ id: 'custom', influence: ' ' }] },
    { task: 'Another task' },
    { include_analysis: false },
  ])
    assert.ok((await report(invalid)).isError)
  const clean = await brief({ direction: 'Print', include_analysis: false })
  assert.ok(clean.text.includes(note))
  assert.doesNotMatch(clean.text, /Observation —|Palette —/)
  assert.equal(clean.rest.length, 1)
  const [image] = clean.rest
  assert.ok(image.type === 'image' && image.mimeType === 'image/jpeg')
  assert.ok(full.rest[0]?.type === 'image' && full.rest[0].data === image.data)
  const decoded = await sharp(Buffer.from(image.data, 'base64'))
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.ok(decoded.info.width > 0 && decoded.info.height > 0)
  const textOnly = await brief({ direction: 'Print', include_images: false })
  assert.equal(textOnly.text, full.text.replace(/· image 1 · \d+ × \d+ px/, '· image omitted'))
  assert.equal(textOnly.structured?.brief_id, full.structured?.brief_id)
  assert.deepEqual(
    (textOnly.structured?.matches as { image_status: string }[]).map((r) => r.image_status),
    ['omitted'],
  )
  assert.equal(textOnly.rest.length, 0)
  assert.match((await brief()).text, /No matching references/)
  await db.saveSettings({
    ...settings,
    revision: settings.revision + 1,
    directions: settings.directions.map((d) =>
      d.id === 'print' ? { ...d, prefer: 'Updated preference' } : d,
    ),
  })
  assert.ok((await report()).isError)

  const upload = await call('add_reference', { project, note })
  const link = new URL(upload.text.trim().split('\n').at(-1)!)
  assert.equal(link.origin, 'http://127.0.0.1:3217')
  const token = new URLSearchParams(link.hash.slice(1)).get('upload')
  assert.ok(token)
  const saved = await ticket(db, token, true)
  assert.equal(saved.project, project)
  assert.equal(saved.note, note)
  await assert.rejects(ticket(db, token, true), /expired or was already used/)
})
