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

import { compose } from '../src/mcp/compose'
import { artDirection } from '../src/lib/studio'

const treatment = artDirection.parse({
  headline: 'Georgia',
  supporting: 'Arial',
  scale: 'bold',
  emphasis: 'offer',
  anchor: 'bottom left',
})

test('director selects typography and negative space, with project faces and copy protected', () => {
  const p = makeBrief([], 'Market', 'Poster saying “Save 40% off through January”').portable
  assert.match(artPrompt('Produce', p, treatment), /bottom left/)
  const pixels = Buffer.alloc(64 * 64 * 3, 245)
  const first = compose(p, treatment, 1080, 1350, pixels, false)
  assert.deepEqual(first.lines, ['Save', '40% off', 'through January'])
  assert.equal(first.styles[1].font, 'Georgia')
  assert.equal(first.styles[0].font, 'Arial')
  assert.ok(first.styles[1].size > first.styles[0].size)
  assert.ok(first.styles[0].y > 50)
  p.guidelines = 'Typeface: Bricolage Grotesque | ExtraBold Condensed\nColor: Forest #173526'
  const branded = compose(p, treatment, 1080, 1350, pixels, false)
  assert.equal(branded.styles[1].font, 'Bricolage Poster')
  assert.equal(branded.styles[1].color, '#173526')
  assert.equal(artDirection.safeParse({ ...treatment, copy: 'overwrite' }).success, false)
  assert.equal(artDirection.safeParse({ ...treatment, headline: 'missing' }).success, false)
})

test('busy subject and logo regions yield to readable corners and old plans still compose', () => {
  const p = makeBrief([], 'Social', 'Post saying “First line\nSecond line”').portable
  const pixels = Buffer.alloc(64 * 64 * 3, 245)
  for (let i = 2048; i < 4096; i += 2) pixels.fill(0, i * 3, i * 3 + 3)
  const moved = compose(p, treatment, 1080, 1350, pixels, true)
  assert.ok(moved.styles.every((l) => l.y < 50 && l.x === 6))
  assert.deepEqual(moved.lines, ['First line', 'Second line'])
  assert.equal(compose(p, undefined, 1080, 1350, pixels, false).styles.length, 2)
  for (let i = 0; i < 2048; i += 2) pixels.fill(0, i * 3, i * 3 + 3)
  const shaded = compose(p, treatment, 1080, 1350, pixels, false)
  assert.ok(shaded.shade)
  assert.equal(shaded.shadeEdge, 'bottom')
})

test('a review proof contains live copy while the original WebP stays clean', async () => {
  const { studioProof } = await import('../src/mcp/studio-proof')
  const p = makeBrief([], 'Field', 'A poster saying “40% off”').portable
  p.guidelines = 'Typeface: Bricolage Grotesque | Bold'
  const data = (
    await sharp({ create: { width: 512, height: 640, channels: 3, background: 'white' } })
      .webp()
      .toBuffer()
  ).toString('base64')
  const doc = await design(p, randomUUID(), 1, data)
  const proof = await studioProof({ ...doc.portable!, text: doc.text }, data)
  assert.ok(proof)
  assert.ok((await sharp(Buffer.from(proof.data, 'base64')).stats()).channels[0].min < 80)
  assert.ok((await sharp(Buffer.from(data, 'base64')).stats()).channels[0].min > 250)
  assert.equal(await studioProof(p, data), undefined)
  assert.equal(doc.portable!.studio!.reviewOnOpen, true)
})
