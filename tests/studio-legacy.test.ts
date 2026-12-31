import test from 'node:test'
import assert from 'node:assert/strict'
import { studioBrief } from '../src/lib/studio-brief'
import { start } from '../src/lib/studio'
import { initialSettings } from '../src/lib/directions'
import type { SavedBrief } from '../src/lib/briefs'
import type { Reference } from '../src/lib/model'

const project = 'Half Acre Club'
const saved: SavedBrief = {
  id: 'legacy',
  title: 'Winter offer',
  direction: 'House style',
  created: '2026-12-26',
  project,
  text: 'Original text',
  task: 'Design a digital poster for print that says "Subscriptions up to 40% off through January 2027"',
  images: ['saved', 'elsewhere', 'gone', 'preview'].map((id) => ({
    id,
    title: id,
    preview: id === 'preview',
  })),
  choices: { override: '', mode: 'auto', selected: [], excluded: [] },
}
const library = {
  settings: initialSettings(),
  references: ['saved', 'elsewhere', 'preview', 'unrelated'].map(
    (id) =>
      ({
        id,
        project: id === 'elsewhere' ? 'Other' : project,
        title: id,
        note: '',
        tags: [],
        colors: [],
        description: '',
      }) as unknown as Reference,
  ),
}
test('open a pre-snapshot brief using saved copy and references without modifying it', () => {
  const before = structuredClone(saved)
  const p = studioBrief(saved, library)
  assert.deepEqual(
    p.assets.map((a) => a.id),
    ['saved'],
  )
  assert.equal(p.warnings.length, 2)
  assert.equal(p.text, saved.text)
  const draft = start(p, new Map())
  assert.deepEqual(draft.copy, ['Subscriptions up to 40% off through January 2027'])
  assert.equal(draft.boards[0].art, null)
  assert.deepEqual(saved, before)
})
test('legacy exact copy excludes prohibited text and respects structured specs', () => {
  const p = studioBrief(
    { ...saved, task: 'Specs: 1080 × 1080 px\nAvoid "Old offer". Use “New season”' },
    library,
  )
  const draft = start(p, new Map())
  assert.deepEqual(draft.copy, ['New season'])
  assert.equal(draft.boards[0].height, 1080)
})
test('keep existing publication data and ignore snapshots from another project', () => {
  const portable = studioBrief(saved, library)
  const next = { ...saved, portable, task: 'Use “Revised”' }
  assert.deepEqual(studioBrief(next, library).publication?.copy, portable.publication?.copy)
  assert.deepEqual(studioBrief({ ...next, project: 'Moved' }, library).publication?.copy, [
    'Revised',
  ])
})
