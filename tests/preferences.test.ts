import { test } from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../src/lib/examples'
import { preferences } from '../src/lib/preferences'
import { makeBrief } from '../src/lib/brief'
const pair = examples()
  .references.slice(0, 2)
  .map((r) => ({
    ...r,
    project: 'Test',
    starred: true,
    colors: ['#171717'],
    tags: ['Brand'],
    description: 'Serif headline and serif title',
  }))
test('visual traits outrank a lone shared tag and disappear on unstar', () => {
  const profile = preferences(pair)
  assert.match(profile.summary, /serif/)
  assert.ok(
    profile.score({ ...pair[0], tags: [] }) >
      profile.score({ ...pair[0], description: 'sans-serif', colors: ['#ff0000'] }),
  )
  assert.equal(preferences([pair[0], { ...pair[1], starred: false }]).summary, '')
})
test('brief patterns respect scope, selection and analysis controls', () => {
  const marker = /Recurring in starred/
  assert.match(makeBrief(pair, 'Test', 'home').text, marker)
  assert.doesNotMatch(makeBrief(pair, '', 'home').text, marker)
  assert.doesNotMatch(makeBrief(pair, 'Test', 'home', undefined, undefined, false).text, marker)
  for (const option of [{ exclude_reference_ids: [pair[0].id] }, { reference_ids: [pair[0].id] }])
    assert.doesNotMatch(
      makeBrief(pair, 'Test', 'home', undefined, undefined, true, option).text,
      marker,
    )
})
