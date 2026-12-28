import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { tasks } from '../src/lib/gut-deck'
import { drawDesign } from '../src/lib/gut-art'
import { layouts } from '../src/lib/gut-layouts'
import { axisKeys, familyAxes, pairSchema, randomPair, usabilityAxes } from '../src/lib/gut-pairs'
import { addGutChanges, gutPreferences } from '../src/lib/gut-check'
import {
  cardAxis,
  isBoth,
  react,
  readSession,
  startSession,
  undo,
  type GutCard,
} from '../src/lib/gut-session'
import { photoById, photoPair, photoSrc, photos } from '../src/lib/gut-photos'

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
test('every real image has a file, a credit and traits it can be matched on', () => {
  const files = readdirSync('public/gut').map((file) => '/gut/' + file)
  assert.deepEqual(files.sort(), photos.map(({ id }) => photoSrc(id)).sort())
  assert.ok(photos.every(({ by, ref, traits }) => by && ref && Object.keys(traits).length))
  for (const axis of axisKeys.filter((key) => !usabilityAxes.includes(key))) {
    const seen: string[] = []
    for (let pair = photoPair(axis, seen); pair; pair = photoPair(axis, seen)) {
      const [a, b] = pair
      assert.notEqual(a.traits[axis], b.traits[axis])
      assert.ok(!seen.includes(a.id) && !seen.includes(b.id))
      seen.push(a.id, b.id)
    }
    assert.ok(seen.length >= 20, axis + ' has enough real images')
  }
})
test('a session never ends, returns every match and restores at any point', () => {
  let s = startSession()
  const shown = new Map<string, { n: number; card: GutCard }>()
  const drawn = new Set<string>()
  const families: number[] = []
  const real: string[] = []
  let compared = 0,
    subtle = 0
  for (let n = 0; n < 1000; n++) {
    const [card] = s.queue
    const axis = cardAxis(card)
    if ('pair' in card) {
      assert.ok(!families.slice(-12).includes(card.pair.family), 'no layout returns soon')
      families.push(card.pair.family)
      drawn.add(drawDesign(card.pair, card.side))
    } else {
      assert.ok(!real.slice(-80).includes(card.photo), 'no real image returns soon')
      assert.equal(photoById(card.photo)?.traits[axis], card.side)
      real.push(card.photo)
    }
    if (usabilityAxes.includes(axis)) subtle++
    if (isBoth(card)) compared++
    else {
      const key = card.match!
      const first = shown.get(key)
      assert.ok(!usabilityAxes.includes(axis), 'subtle traits are only compared side by side')
      if (first) {
        assert.ok(n - first.n >= 5, 'matched designs stay apart')
        assert.notEqual(first.card.side, card.side)
        assert.equal(cardAxis(first.card), axis)
        if ('pair' in card && 'pair' in first.card) {
          const { pair } = first.card
          const { family, dark, serif, round } = card.pair
          assert.notEqual(pair.family, family, 'the match is a different design')
          assert.deepEqual([pair.dark, pair.serif, pair.round], [dark, serif, round])
        } else assert.ok('photo' in card && 'photo' in first.card, 'real images match real images')
        shown.delete(key)
      } else shown.set(key, { n, card })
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
  assert.equal(compared, 500)
  assert.ok(subtle < 150, 'near-identical pairs stay rare')
  assert.ok(shown.size < 12, 'first ratings do not pile up')
  assert.ok(drawn.size > (1000 - real.length) * 0.95, 'repeats are rare')
  assert.ok(real.length > 200, 'real images keep coming')
  assert.equal(s.unsaved.count, 1000)
})
test('a consistent taste is learned and mixed votes are not', () => {
  const play = (vote: (side: number, axis: string, both?: boolean) => number, turns: number) => {
    let s = startSession()
    for (let n = 0; n < turns; n++)
      s = react(s, vote(s.queue[0].side, cardAxis(s.queue[0]), isBoth(s.queue[0])))
    return gutPreferences(addGutChanges(undefined, s.unsaved))
  }
  assert.equal(
    play((_side, _axis, both) => (both ? 1 : 2), 200),
    null,
  )
  const learned = play((side, axis) => (axis === 'tone' ? side * 2 : 1), 60)
  assert.deepEqual(learned, { favor: ['Dark backgrounds'], avoid: ['Light backgrounds'] })
})
test('unusable drafts are ignored and older ones still open', () => {
  const { seen, ...older } = startSession()
  assert.ok(seen)
  assert.deepEqual(readSession(older)?.seen, [])
  const gone = { photo: 'gone', axis: 'type', side: 0, match: '0' }
  assert.equal(readSession({ ...startSession(), queue: [gone] }), null)
  assert.equal(readSession(null), null)
  assert.equal(readSession({ ...startSession(), queue: [] }), null)
  assert.equal(readSession({ order: [1], votes: [2] }), null)
})
