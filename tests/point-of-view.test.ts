import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialSettings, type Direction } from '../src/lib/directions'
import { examples } from '../src/lib/examples'
import type { GutResult } from '../src/lib/gut-check'
import {
  cast,
  headline,
  inkOn,
  look,
  phrases,
  pointOfView,
  posterCast,
  posterColors,
  posterLines,
} from '../src/lib/point-of-view'

const written = (prefer: string, avoid = ''): Direction => ({
  ...initialSettings().directions[0],
  prefer,
  avoid,
})
const soft: GutResult = {
  version: 1,
  enabled: true,
  votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0],
}

test('titles are short phrases in the person’s own words', () => {
  assert.deepEqual(
    phrases('I love unexpected compositions, confident use of negative space, and warm light.'),
    ['unexpected compositions', 'confident use of negative space', 'warm light'],
  )
  assert.deepEqual(phrases('Motion should feel fluid.'), ['fluid'])
  // Clauses that only make sense in their sentence are left out.
  assert.deepEqual(phrases('Make sure every screen earns its place on the page.'), [])
  assert.deepEqual(phrases(''), [])
})
test('a short order becomes the headline, with a phrase and a default behind it', () => {
  assert.equal(
    headline(written('Warm light.', "Avoid pills. Don't play it safe.")),
    'Don’t play it safe',
  )
  assert.equal(headline(written('I like warm light and wood.')), 'warm light')
  assert.equal(headline(written('')), 'Less slop')
  assert.deepEqual(posterLines('Don’t play it safe'), ['Don’t', 'play it', 'safe'])
})
test('chosen references lead, then stars, then every project in turn', () => {
  const library = examples()
  const [a, b] = library.references.slice(-2)
  const refs = cast(
    { ...library, references: library.references.map((r) => ({ ...r, starred: r.id === b.id })) },
    { ...written(''), picks: [{ id: a.id, focus: [] }] },
  )
  assert.deepEqual(
    refs.slice(0, 2).map((r) => r.id),
    [a.id, b.id],
  )
  assert.equal(new Set(refs.map((r) => r.id)).size, refs.length)
})
test('Gut Check draws the poster and disagreements with the words are named', () => {
  const direction = written('Warm light.', 'Avoid excessive rounded corners, stock photos.')
  const settings = { ...initialSettings(), directions: [direction], gutCheck: soft }
  const pov = pointOfView(examples(), settings, direction)
  assert.ok(pov.look.round && pov.look.soft && !pov.look.dark)
  assert.deepEqual(
    pov.clashes.map((c) => c.about),
    ['rounded corners'],
  )
  // The film doesn't cross out what the poster is about to use.
  assert.deepEqual(pov.never, ['stock photos'])
  const paused = pointOfView(
    examples(),
    { ...settings, gutCheck: { ...soft, enabled: false } },
    direction,
  )
  assert.ok(!paused.look.round && !paused.clashes.length)
  // Gut Check belongs to the default direction, so other posters ignore it.
  const other = { ...direction, id: 'other' }
  const second = pointOfView(examples(), { ...settings, directions: [direction, other] }, other)
  assert.ok(!second.learns && !second.look.round && !second.clashes.length)
  assert.ok(look(['Serif headlines']).serif && !look(['Sans-serif headlines']).serif)
})
test('the walk hangs every picture once, in rooms that change color', () => {
  const settings = initialSettings()
  const direction = written('Warm light, soft paper.')
  const { rooms, refs } = pointOfView(examples(), settings, direction)
  assert.deepEqual(
    rooms.flatMap((r) => r.refs.map((x) => x.id)),
    refs.map((r) => r.id),
  )
  rooms.slice(1).forEach((r, i) => assert.notEqual(r.color, rooms[i].color))
})
test('poster type stays readable on its ground and pictures', () => {
  const settings = initialSettings()
  const pov = pointOfView(examples(), settings, settings.directions[0])
  const { ground, type } = posterColors(pov)
  assert.notEqual(ground, type)
  assert.equal(posterCast(pov.refs, type).length, pov.refs.length)
  assert.equal(inkOn('#ffffff'), '#070706')
  assert.equal(inkOn('#101010'), '#fffdf8')
})
test('an empty library is handled', () => {
  const settings = initialSettings()
  const pov = pointOfView({ references: [], projects: [] }, settings, settings.directions[0])
  assert.equal(pov.ready, false)
  assert.deepEqual([pov.shots, pov.rooms, pov.never, pov.saves], [[], [], [], []])
  assert.doesNotThrow(() => posterColors(pov))
})
