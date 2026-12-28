import test from 'node:test'
import assert from 'node:assert/strict'
import { tasks } from '../src/lib/gut-deck'
import { drawDesign } from '../src/lib/gut-art'
import { layouts } from '../src/lib/gut-layouts'
import { axisKeys, familyAxes, pairSchema, randomPair, usabilityAxes } from '../src/lib/gut-pairs'
import {
  addExamples,
  addGutChanges,
  examplesOf,
  examplesPerTrait,
  gutPreferences,
} from '../src/lib/gut-check'
import {
  react,
  readSession,
  recentExamples,
  startSession,
  undo,
  type GutCard,
} from '../src/lib/gut-session'

test('every trait can be compared, and each pair draws two different designs', () => {
  const seen = new Set<string>()
  tasks.forEach((_, family) => {
    const others = tasks.map((_, i) => i).filter((i) => i !== family)
    for (const axis of familyAxes(family)) {
      seen.add(axis)
      for (let variant = 0; variant < 5; variant++) {
        const pair = { ...randomPair(axis, others), family, variant }
        pairSchema.parse(pair)
        const sides = drawDesign(pair, 0) + drawDesign(pair, 1)
        assert.notEqual(drawDesign(pair, 0), drawDesign(pair, 1), family + ' ' + axis)
        assert.doesNotMatch(sides, /undefined|NaN/)
        // A bare ampersand stops the whole picture from loading.
        assert.doesNotMatch(sides, /&(?!\w+;)/)
      }
    }
  })
  assert.equal(seen.size, axisKeys.length)
  assert.equal(layouts.length + 12, tasks.length)
})
test('a session never ends, returns every match and restores at any point', () => {
  let s = startSession()
  const shown = new Map<string, { n: number; card: GutCard }>()
  const drawn = new Set<string>()
  const families: number[] = []
  let compared = 0,
    subtle = 0
  for (let n = 0; n < 1000; n++) {
    const [card] = s.queue
    const { family, axis, dark, serif, round } = card.pair
    assert.ok(!families.slice(-12).includes(family), 'no layout returns soon')
    families.push(family)
    drawn.add(drawDesign(card.pair, card.side))
    if (usabilityAxes.includes(axis)) subtle++
    if (card.both) compared++
    else {
      const key = card.match!
      const first = shown.get(key)
      assert.ok(!usabilityAxes.includes(axis), 'subtle traits are only compared side by side')
      if (first) {
        assert.ok(n - first.n >= 5, 'matched designs stay apart')
        const { pair, side } = first.card
        assert.notEqual(side, card.side)
        assert.notEqual(pair.family, family, 'the match is a different design')
        assert.deepEqual([pair.axis, pair.dark, pair.serif, pair.round], [axis, dark, serif, round])
        shown.delete(key)
      } else shown.set(key, { n, card })
    }
    assert.deepEqual(readSession(JSON.parse(JSON.stringify(s))), s)
    const next = react(s, n % 3)
    // Undo shows the same card again and takes back its points.
    const back = undo(next)
    assert.deepEqual(back.queue[0], card)
    assert.deepEqual(back.unsaved.scores, s.unsaved.scores)
    assert.equal(back.unsaved.count, s.unsaved.count)
    // Only the latest hundred designs wait to be saved, so past that the oldest is let go.
    if ((s.unsaved.examples?.length ?? 0) < 100) assert.deepEqual(back.unsaved, s.unsaved)
    assert.deepEqual(back.waiting, s.waiting)
    s = next
  }
  assert.equal(compared, 500)
  assert.ok(subtle < 150, 'near-identical pairs stay rare')
  assert.ok(shown.size < 12, 'first ratings do not pile up')
  assert.ok(drawn.size > 950, 'repeats are rare')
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

test('every learned trait keeps the designs that won, and undo takes one back out', () => {
  let s = startSession()
  const wins = new Map<string, string[]>()
  // Someone who always prefers the first version of a trait.
  for (let n = 0; n < 200; n++) {
    const [card] = s.queue
    const after = react(s, card.side === 0 ? 2 : 0)
    const added = after.unsaved.scores[card.pair.axis]?.[0] ?? 0
    if (added > (s.unsaved.scores[card.pair.axis]?.[0] ?? 0)) {
      const won = after.unsaved.examples!.at(-1)!
      assert.equal(won.pair.axis, card.pair.axis)
      assert.equal(
        won.side,
        0,
        'the winner shows the preferred version, even when the loser is rated last',
      )
      const list = wins.get(card.pair.axis) ?? []
      wins.set(card.pair.axis, [...list, JSON.stringify(won)])
    }
    s = after
  }
  const saved = addExamples([], s.unsaved.examples)
  const learned = gutPreferences(addGutChanges(undefined, s.unsaved))!
  for (const trait of [...learned.favor, ...learned.usability!]) {
    const designs = examplesOf(trait, saved)
    assert.ok(designs.length > 0 && designs.length <= examplesPerTrait, trait)
    const all = wins.get(designs[0].pair.axis)!
    assert.deepEqual(
      designs.map((d) => JSON.stringify(d)),
      all.slice(-designs.length),
    )
  }
  for (const trait of learned.avoid) assert.equal(examplesOf(trait, saved).length, 0)
  assert.ok(recentExamples(s).length > 0)
  // Undoing a rating that was already saved removes its design from the library.
  const [card] = s.queue
  const sent = { ...s, unsaved: { count: 0, scores: {} } }
  const voted = react(sent, card.side === 0 ? 2 : 0)
  const stored = addExamples([], voted.unsaved.examples)
  const back = undo({ ...voted, unsaved: { count: 0, scores: {} } })
  assert.equal(addExamples(stored, back.unsaved.examples).length, 0)
})
