import test from 'node:test'
import assert from 'node:assert/strict'
import { tasks } from '../src/lib/gut-deck'
import { drawDesign } from '../src/lib/gut-art'
import { axisKeys, familyAxes, pairKey, pairSchema, randomPair } from '../src/lib/gut-pairs'
import { addGutChanges, gutPreferences } from '../src/lib/gut-check'
import { react, readSession, startSession, undo } from '../src/lib/gut-session'

test('every trait can be compared, and each pair draws two different designs', () => {
  const seen = new Set<string>()
  tasks.forEach((_, family) => {
    const others = tasks.map((_, i) => i).filter((i) => i !== family)
    for (const axis of familyAxes(family)) {
      const pair = { ...randomPair(axis, others), family }
      pairSchema.parse(pair)
      seen.add(axis)
      assert.notEqual(drawDesign(pair, 0), drawDesign(pair, 1), family + ' ' + axis)
      assert.doesNotMatch(drawDesign(pair, 0) + drawDesign(pair, 1), /undefined|NaN/)
    }
  })
  assert.equal(seen.size, axisKeys.length)
})
test('a session never ends, returns every match and restores at any point', () => {
  let s = startSession()
  const shown = new Map<string, number>()
  const pairs = new Set<string>()
  let compared = 0
  for (let n = 0; n < 1000; n++) {
    const [card] = s.queue
    const key = pairKey(card.pair)
    pairs.add(key)
    if (card.both) compared++
    else {
      if (shown.has(key)) {
        assert.ok(n - shown.get(key)! >= 5, 'matched designs stay apart')
        shown.delete(key)
      } else shown.set(key, n)
    }
    assert.deepEqual(readSession(JSON.parse(JSON.stringify(s))), s)
    const next = react(s, n % 3)
    // Undo shows the same card again and takes back its points.
    const back = undo(next)
    assert.deepEqual(back.queue[0], card)
    assert.deepEqual(back.unsaved, s.unsaved)
    assert.deepEqual(back.waiting, s.waiting)
    s = next
  }
  assert.equal(compared, 200)
  assert.ok(shown.size < 12, 'first ratings do not pile up')
  assert.ok(pairs.size > 540, 'repeats are rare')
  assert.equal(s.unsaved.count, 1000)
})
test('a consistent taste is learned and mixed votes are not', () => {
  const play = (vote: (side: number, axis: string, both?: boolean) => number, turns: number) => {
    let s = startSession()
    for (let n = 0; n < turns; n++)
      s = react(s, vote(s.queue[0].side, s.queue[0].pair.axis, s.queue[0].both))
    return gutPreferences(addGutChanges(undefined, s.unsaved))
  }
  assert.equal(
    play((_side, _axis, both) => (both ? 1 : 2), 200),
    null,
  )
  const learned = play((side, axis) => (axis === 'tone' ? side * 2 : 1), 60)
  assert.deepEqual(learned, { favor: ['Dark backgrounds'], avoid: ['Light backgrounds'] })
})
test('unusable drafts are ignored', () => {
  assert.equal(readSession(null), null)
  assert.equal(readSession({ ...startSession(), queue: [] }), null)
  assert.equal(readSession({ order: [1], votes: [2] }), null)
})
