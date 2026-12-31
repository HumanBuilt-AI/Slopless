import assert from 'node:assert/strict'
import test from 'node:test'
import { improves, inspect, luminance, readable } from '../src/lib/layout-review'
import { lineAt, type Board } from '../src/lib/studio'

const b: Board = {
  width: 1000,
  height: 1000,
  paper: '#ffffff',
  logo: '',
  art: null,
  mark: { x: 77, y: 5, size: 17 },
  lines: [lineAt(0, 1000, 1000), lineAt(1, 1000, 1000)],
}
const box = { index: 0, x: 60, y: 60, r: 400, bottom: 150 }
test('check contrast at ink pixels, preserving readable colors and the original board', () => {
  const white = luminance(255, 255, 255)
  assert.equal(readable('#ffffff', [white], 3), false)
  assert.ok(readable('#111111', [white], 4.5))
  const weak = inspect(b, [box], new Map([[0, [0, 0, 0]]]))
  assert.deepEqual(weak.issues, ['Line 1 has low contrast.'])
  assert.equal(weak.next.lines[0].color, '#fffdf6')
  assert.equal(b.lines[0].color, '#232720')
  const clean = inspect(b, [box], new Map([[0, [white]]]))
  assert.deepEqual(clean.next, b)
  assert.deepEqual(clean.issues, [])
})
test('move clipped text into the canvas and separate collisions without moving logos or inline runs', () => {
  const clipped = inspect(b, [{ ...box, x: -50 }], new Map())
  assert.equal(clipped.next.lines[0].x, 15)
  const logo = { ...box, index: -1 }
  const hit = inspect(b, [box, logo], new Map())
  assert.match(hit.issues[0], /overlaps logo/)
  assert.ok(hit.next.lines[0].y > b.lines[0].y)
  assert.deepEqual(hit.next.mark, b.mark)
  const inline = structuredClone(b)
  inline.lines[1].inlineGap = 0.1
  assert.deepEqual(inspect(inline, [box, logo], new Map()).next, inline)
  assert.equal(improves(['a', 'b'], ['c']), false)
  assert.equal(improves(['a'], ['a']), false)
  assert.equal(improves(['a', 'b'], ['b']), true)
})

test('resolve a collision by moving the lead-in up when the offer cannot move down', () => {
  const lead = { index: 0, x: 60, y: 705, r: 390, bottom: 755 }
  const offer = { index: 1, x: 60, y: 610, r: 420, bottom: 760 }
  const date = { index: 2, x: 60, y: 805, r: 410, bottom: 875 }
  const board = { ...b, lines: [75, 75, 87].map((y) => ({ ...b.lines[0], y })) }
  const result = inspect(board, [lead, offer, date], new Map())
  assert.ok(result.next.lines[0].y < result.next.lines[1].y)
  assert.equal(result.next.lines[1].y, 75)
  const blocked = inspect(
    board,
    [lead, offer, date, { index: -1, x: 60, y: 495, r: 415, bottom: 605 }],
    new Map(),
  )
  assert.deepEqual(blocked.next, board)
})
