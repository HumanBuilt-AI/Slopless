import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeBrief } from '../src/lib/brief'
import { initialSettings } from '../src/lib/directions'
import type { Reference } from '../src/lib/model'
import { givenName, namesProduct, productPhotos, productTask } from '../src/lib/product'

const project = 'Soma'
const photo = (id: string, title: string, extra: Partial<Reference> = {}): Reference => ({
  id,
  title,
  project,
  created: '2026-01-01',
  note: '',
  description: '',
  source: '',
  tags: [],
  colors: [],
  width: 1536,
  height: 1024,
  starred: false,
  method: 'local',
  ...extra,
})
const logo = photo('logo', 'SOMA-logo', { logo: true })
const photos = [1, 2, 3, 4].map((n) => photo('p' + n, 'product' + n))
const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
const ring = 'Instagram post announcing the launch of our new ring'

test('a launch brief carries every product photo, even when the wording matches none', () => {
  const mood = photo('mood', 'stairwell')
  const refs = [logo, mood, ...photos]
  const brief = makeBrief(refs, project, ring)
  assert.deepEqual(ids(brief.matches), ['p1', 'p2', 'p3', 'p4', 'logo'])
  assert.deepEqual(ids(brief.project_candidates), ['mood'])
  // The copied brief and downloads carry the same images.
  assert.deepEqual(ids(brief.portable.assets), ids(brief.matches))
  assert.doesNotMatch(brief.portable.warnings.join(' '), /No matches/)
  assert.match(brief.matches[0].reason, /^Product photo · Soma/)

  const pick = (task: string) => ids(makeBrief(refs, project, task).matches)
  assert.deepEqual(pick('Poster for our summer hours'), ['logo'])
  assert.deepEqual(pick('Launch post using product 4'), ['p4', 'logo'])
  assert.deepEqual(pick(ring + ' without product photos'), ['logo'])
  const chosen = makeBrief(refs, project, ring, undefined, undefined, true, {
    reference_ids: ['p2'],
  })
  assert.deepEqual(ids(chosen.matches), ['p2'])
  const fewer = makeBrief(refs, project, ring, undefined, undefined, true, {
    exclude_reference_ids: ['p3'],
  })
  assert.deepEqual(ids(fewer.matches), ['p1', 'p2', 'p4', 'logo'])
})

test('product photos stop at the image limit and say how many were left out', () => {
  const many = Array.from({ length: 15 }, (_, i) => photo('m' + i, 'product-' + (i + 1)))
  const brief = makeBrief([logo, ...many], project, ring)
  assert.equal(brief.matches.length, 12)
  assert.ok(ids(brief.matches).includes('logo'))
  assert.match(brief.portable.warnings.join(' '), /4 product photos did not fit/)
})

test('photos titled with the brand name count as its products', () => {
  const coke = (id: string, title: string, extra = {}) =>
    photo(id, title, { project: 'Coke', ...extra })
  const refs = [
    coke('logo', 'Coca-Cola-Logo', { logo: true }),
    coke('spare', 'Coca-Cola-Logo'),
    coke('cherry', 'Coca-Cola-Cherry'),
    coke('lemon', 'Coca-Cola-Lemon'),
    coke('original', 'Coca-Cola-Original-Taste'),
    coke('zero', 'Coca-Cola-Zero-Sugar'),
    coke('mood', 'Diner at night'),
  ]
  const matched = (task: string) => ids(makeBrief(refs, 'Coke', task).matches)
  const cans = ['cherry', 'lemon', 'original', 'zero', 'logo']
  // The brand is not in this wording, so nothing but the product rule can match.
  assert.deepEqual(matched('Poster for our new product lineup'), cans)
  const named = matched('Create a digital print poster for Coca-Cola’s new product lineup')
  for (const id of cans) assert.ok(named.includes(id), id)
  assert.ok(!named.includes('mood'))
  assert.match(makeBrief(refs, 'Coke', 'New product lineup').text, /which are new, ask instead/)
})

test('product photos and product tasks are told apart from similar words', () => {
  const shows = productPhotos([logo], project)
  assert.ok(shows(photo('a', 'IMG_2', { file: 'Product_4.png' })))
  assert.ok(shows(photo('a', 'box', { tags: ['packaging'] })))
  assert.ok(shows(photo('a', 'x', { description: 'A product photo of a ring.' })))
  assert.ok(!shows(photo('a', 'Product page')))
  assert.ok(!shows(photo('a', 'production still')))
  assert.ok(!shows(logo))
  for (const task of ['A launch post', 'Pre-order email', 'New product poster'])
    assert.ok(productTask(task), task)
  for (const task of [
    'Launch party flyer',
    'Launch our new website',
    'Portfolio for a product designer',
    'Production schedule',
  ])
    assert.ok(!productTask(task), task)
})

test('a launch brief carries the product name, or says how to find it', () => {
  const missing = makeBrief([logo, ...photos], project, ring)
  assert.equal(missing.needsName, true)
  for (const text of [missing.text, missing.portable.text])
    assert.match(text, /Product name — Not given\..*ask the user to confirm it\. Never make one up/)

  const named = makeBrief([logo, ...photos], project, ring + '\nProduct name: SŌMA One')
  assert.equal(named.needsName, false)
  assert.deepEqual(ids(named.matches), ids(missing.matches))
  for (const text of [named.text, named.portable.text])
    assert.match(text, /Product name — "SŌMA One"\./)
  // A numbered name does not pick a photo.
  assert.deepEqual(
    ids(makeBrief([logo, ...photos], project, ring + '\nProduct name: Product 4').matches),
    ids(missing.matches),
  )

  const settings = initialSettings()
  settings.assignments.push({ project, guidelines: 'Quiet voice.\n- **Product name:** One' })
  const saved = makeBrief([logo, ...photos], project, ring, settings)
  assert.equal(saved.needsName, false)
  assert.match(saved.portable.text, /Product name — "One"\./)
  assert.equal(makeBrief([logo, ...photos], project, 'Summer hours poster').needsName, false)
})

test('a name in the task counts, but the brand alone does not', () => {
  for (const task of [
    'Instagram post announcing the launch of SŌMA One',
    'Introducing the Aura Ring, a product for sleep',
    'Launch post for a ring called “One”',
  ])
    assert.ok(namesProduct(task, project), task)
  for (const task of [ring, 'Launch post for SŌMA', 'Launching Soma', 'Launch for Instagram'])
    assert.ok(!namesProduct(task, project), task)
  assert.equal(givenName('Product name: “One”', ''), 'One')
  assert.equal(givenName('Say the product name: loud', ''), '')
})
