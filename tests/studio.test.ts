import assert from 'node:assert/strict'
import test from 'node:test'
import { start, layout, originalAssets } from '../src/lib/studio'
import type { Portable } from '../src/lib/portable'
const brief = {
  project: 'Half Acre Club',
  guidelines: 'Color: Ink #222222',
  publication: {
    task: 'Specs: 1792 × 2240 px\nExact copy: “Subscriptions up to 40% off through January 2027”',
    copy: [],
  },
  assets: [
    'Required image',
    'Required image',
    'Required image',
    'Required image',
    'Official logo',
    'Inspiration only',
    'Visual reference',
    'Required image',
    'Official logo',
  ].map((role, n) => ({ id: String(n), role, original: n === 7 ? undefined : 'png' })),
} as unknown as Portable
const files = new Map(
  Array.from({ length: 8 }, (_, n) => [String(n), { file: new Uint8Array([1]) }] as const),
)
test('four original posters share copy while placement and artwork remain independent', () => {
  const d = start(brief, files)
  assert.equal(d.boards.length, 4)
  assert.deepEqual(d.copy, ['Subscriptions up to 40% off through January 2027'])
  assert.equal(d.boards[0].width, 1792)
  assert.equal(d.boards[0].height, 2240)
  assert.ok(d.boards.every((b) => b.logo === '4'))
  d.boards[0].lines[0].x = 20
  assert.equal(d.boards[1].lines[0].x, 6)
  assert.deepEqual(layout.parse(d), d)
})
test('references, missing assets and previews cannot become production layers', () => {
  assert.deepEqual(
    originalAssets(brief, files).map((a) => a.id),
    ['0', '1', '2', '3', '4'],
  )
  const d = start(brief, new Map())
  assert.equal(d.boards.length, 1)
  assert.equal(d.boards[0].art, null)
  assert.equal(d.boards[0].logo, '')
})
test('multiple logos require an explicit choice', () => {
  const f = new Map(files)
  f.set('8', { file: new Uint8Array([1]) })
  assert.equal(start(brief, f).boards[0].logo, '')
})
test('malformed layouts and external image sources fail validation', () => {
  const d = start(brief, files)
  assert.equal(layout.safeParse({ ...d, copy: [] }).success, false)
  assert.equal(
    layout.safeParse({
      ...d,
      boards: [{ ...d.boards[0], art: { kind: 'url', url: 'https://example.com' } }],
    }).success,
    false,
  )
  assert.equal(
    layout.safeParse({ ...d, boards: [{ ...d.boards[0], width: 100000 }] }).success,
    false,
  )
})
