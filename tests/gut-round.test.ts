import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deck, gutImage } from '../src/lib/gut-deck'
import { gutCheckSchema, designIds, gutPreferences } from '../src/lib/gut-check'
import { start, readDraft, savedRound, undoVote, resultOf, advance } from '../src/lib/gut-round'

test('every contrast has two distinct assets and reciprocal partners', () => {
  const assets = new Set<string>()
  assert.equal(deck.length, 120)
  for (const card of deck) {
    const partner = deck[card.partner - 1]
    assert.equal(partner.partner, card.id)
    assert.equal(partner.task, card.task)
    assert.equal(partner.axis, card.axis)
    assert.notEqual(partner.trait, card.trait)
    assets.add(readFileSync('public' + gutImage(card.id), 'base64'))
  }
  assert.equal(assets.size, deck.length)
})
test('each round covers all tasks and axes, spaces pairs apart and resumes at every step', () => {
  for (let i = 0; i < 100; i++) {
    let r = start()
    const first = r.order.slice(0, 12).map((id) => deck[id - 1])
    assert.equal(new Set(first.map((c) => c.task)).size, 12)
    assert.equal(new Set(first.map((c) => c.axis)).size, 10)
    assert.equal(first.filter((c) => c.usability).length, 3)
    assert.deepEqual(
      r.order.slice(12),
      first.map((c) => c.partner),
    )
    for (let n = 0; n < 30; n++) {
      assert.deepEqual(readDraft(r), r)
      assert.equal(resultOf(r), null)
      const next = advance(r, i % 3 === 0 ? 1 : Math.floor(Math.random() * 3))
      assert.deepEqual(undoVote(next), r)
      r = next
    }
    const result = gutCheckSchema.parse(resultOf(r))
    assert.deepEqual(savedRound(result), r)
    assert.deepEqual(readDraft(r), r)
    if (i % 3 === 0) assert.equal(gutPreferences(result), null)
  }
})
test('a follow-up checks a weak signal on a different example', () => {
  let r = start()
  const weak = deck[r.order[0] - 1]
  for (let i = 0; i < 24; i++) r = advance(r, i === 0 ? 2 : 1)
  const follow = deck[r.order[24] - 1]
  assert.equal(follow.axis, weak.axis)
  assert.notEqual(follow.task, weak.task)
  assert.equal(readDraft({ ...r, order: r.order.slice(0, 24) }), null)
  assert.equal(readDraft({ ...r, order: [...r.order.slice(0, 24), weak.id] }), null)
})
test('legacy drafts preserve their ordering and completed votes', () => {
  const r = readDraft({ order: [...designIds].reverse(), votes: [2, ...Array(11).fill(1)] })
  assert.ok(r)
  assert.deepEqual(resultOf(r), { version: 1, votes: [...Array(11).fill(1), 2], enabled: true })
  assert.equal(readDraft({ order: designIds, votes: [] }), null)
  assert.equal(readDraft({ ...r, votes: [-1] }), null)
})
