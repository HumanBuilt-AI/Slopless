import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { makeBrief } from '../src/lib/brief'
import { artPrompt, design } from '../src/mcp/studio-output'
import { start, studioDocument } from '../src/lib/studio'
import { briefInput } from '../src/lib/briefs'

test('generated backgrounds remain separate from the exact live copy across projects', async () => {
  const data = (
    await sharp({ create: { width: 800, height: 1000, channels: 3, background: '#222222' } })
      .webp()
      .toBuffer()
  ).toString('base64')
  for (const [project, copy, spec] of [
    ['Print', 'An annual subscription at 45% off through January', 'Specs: 1792 × 2240 px'],
    ['Social', 'Winter sale. Ends January 1, 2027', 'Specs: 1:1'],
    ['Art', '', ''],
  ]) {
    const p = makeBrief([], project, 'Poster with “' + copy + '”\n' + spec).portable
    const prompt = artPrompt('A still life ' + copy, p)
    assert.match(prompt, /No words/)
    if (copy) assert.ok(!prompt.includes(copy))
    const id = randomUUID()
    const doc = await design(p, id, 2, data)
    const stored = briefInput.parse(JSON.parse(JSON.stringify(doc)))
    const layout = start(stored.portable! as typeof p, new Map())
    const b = layout.boards[0]
    assert.deepEqual(
      [b.width, b.height],
      project === 'Print' ? [1792, 2240] : project === 'Social' ? [1000, 1000] : [800, 1000],
    )
    assert.deepEqual(b.art, { kind: 'history', id, attempt: 2 })
    assert.equal(layout.copy.join(' '), copy)
    assert.equal(b.lines.length, layout.copy.length)
    assert.equal(b.lines[0].color, '#fffdf6')
    assert.ok(!JSON.stringify(stored).includes(data))
    layout.copy[0] = 'Changed'
    assert.equal(doc.portable!.studio!.layout.copy.join(' '), copy)
    assert.equal(studioDocument.safeParse({ ...doc.portable!.studio, version: 2 }).success, false)
    assert.equal(
      studioDocument.safeParse({ ...doc.portable!.studio, source: { id, attempt: 1 } }).success,
      false,
    )
  }
})

test('hosted publication verifies owner, project and attempt before an insert', async (t) => {
  const { cloudHistory } = await import('../src/lib/history-cloud')
  const owner = randomUUID(),
    id = randomUUID()
  const p = makeBrief([], 'Ceramics', 'Instagram post saying “Winter sale”').portable
  const data = (
    await sharp({ create: { width: 512, height: 256, channels: 3, background: '#fafafa' } })
      .webp()
      .toBuffer()
  ).toString('base64')
  const doc = await design(p, id, 3, data)
  const board = doc.portable!.studio!.layout.boards[0]
  assert.deepEqual([board.width, board.height], [1080, 1350])
  let inserts = 0,
    visible = false
  t.mock.method(globalThis, 'fetch', async (raw: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(raw))
    if (url.pathname.endsWith('/slo_briefs')) {
      assert.equal(init?.method, 'POST')
      const row = JSON.parse(String(init?.body))
      assert.equal(row.owner, owner)
      assert.equal(row.project, p.project)
      assert.equal(row.body.portable.studio.source.id, id)
      inserts++
      return new Response(null, { status: 201 })
    }
    assert.equal(url.searchParams.get('owner'), 'eq.' + owner)
    assert.equal(url.searchParams.get('id'), 'eq.' + id)
    if (url.pathname.endsWith('/slo_creative_history')) {
      assert.equal(url.searchParams.get('project'), 'eq.' + p.project)
      return Response.json([{ id }])
    }
    assert.equal(url.searchParams.get('attempt'), 'eq.3')
    return Response.json(visible ? [{ attempt: 3 }] : [])
  })
  const db = cloudHistory('https://example.invalid', 'mock', owner)
  await assert.rejects(db.publish!(doc), /Background unavailable/)
  assert.equal(inserts, 0)
  visible = true
  await db.publish!(doc)
  assert.equal(inserts, 1)
})
