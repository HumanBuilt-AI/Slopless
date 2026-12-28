import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { examples } from '../src/lib/examples'
import { makeBrief } from '../src/lib/brief'
import { originFor } from '../src/lib/server'
import { localStore } from '../src/lib/local'
import { invite, ticket, digest, demoImage } from '../src/lib/store'
import { describe } from '../src/lib/images'
import { sourceUrl } from '../src/lib/model'

test('only relevant references from the selected project', () => {
  const refs = examples().references
  const brief = makeBrief(refs, 'studio SITE', 'architecture portfolio')
  assert.ok(brief.matches.length && brief.matches.length <= 3)
  assert.ok(brief.matches.every((r) => r.project === 'Studio site'))
  assert.match(brief.text, /Forma Studio/)
  assert.doesNotMatch(brief.text, /Wildland Journal/)
  assert.equal(brief.checks[0].name, 'Give the work room')
})
test('no invented matches with an empty or unrelated library', () => {
  const brief = makeBrief(examples().references, 'Studio site', 'analytics dashboard')
  assert.equal(brief.matches.length, 0)
  assert.equal(brief.checks[0].name, 'Make comparison easy')
  assert.match(makeBrief([], 'Example', 'settings').text, /No matching references/)
})
test('reject unsafe sources, remote hostnames and malformed images', async () => {
  assert.equal(sourceUrl.safeParse('javascript:alert(1)').success, false)
  assert.throws(() =>
    originFor(new Request('http://example.org', { headers: { host: 'example.org' } })),
  )
  await assert.rejects(describe(Buffer.from('not an image'), false), /valid PNG/)
  const r = await describe(await demoImage('offset'), false)
  assert.ok(r.info.colors.length)
  assert.equal(r.info.width, 1200)
  assert.equal(r.info.method, 'local')
})
test('MCP requires an active key and uploads expire, can only be redeemed once and die on revocation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const db = localStore(dir)
  assert.throws(() => localStore(dir, ''))
  assert.throws(() => localStore(dir, 'invalid'))
  const key = String(db.key!('create'))
  const client = localStore(dir, key)
  const input = { project: 'Studio site', source: '', note: 'test' }
  await db.issue(digest('expired'), { ...input, expires: Date.now() - 1 })
  await assert.rejects(ticket(db, 'expired'))
  const token = await invite(client, input)
  assert.equal((await ticket(db, token)).note, 'test')
  const attempts = await Promise.allSettled([ticket(db, token, true), ticket(db, token, true)])
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
  const last = await invite(client, input)
  db.key!('revoke')
  assert.throws(() => localStore(dir, key))
  await assert.rejects(ticket(db, last))
})
test('starter cleanup preserves original uploads, notes and custom projects after a reload', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const db = localStore(dir)
  const sample = (await db.list()).references[0]
  await db.addProject('Personal')
  await db.create(
    { ...sample, example: undefined, id: 'mine', note: 'My original note', method: 'local' },
    Buffer.from('my-file'),
  )
  db.clearExamples!()
  const state = await localStore(dir).list()
  assert.deepEqual(state.projects, ['Studio site', 'Personal'])
  assert.equal(state.references.length, 1)
  assert.equal(state.references[0].note, 'My original note')
  assert.equal(String(await db.image(state.references[0])), 'my-file')
})

import {
  initialSettings,
  validateSettings,
  currentSettings,
  resolveDirection,
  starters,
} from '../src/lib/directions'
import { artwork, searchArt } from '../src/lib/discovery'
test('named directions resolve in order, share only pinned items, and separate observations from notes', () => {
  const library = examples()
  const s = initialSettings()
  s.directions[0].prefer = 'Strong editorial type'
  s.directions[0].picks = [{ id: 'example-wilder', focus: ['Typography'] }]
  s.directions.push({
    id: 'utility',
    name: 'Utility',
    avoid: 'Background patterns',
    prefer: '',
    picks: [],
  })
  s.assignments.push({ project: 'Product UI', directionId: 'utility' })
  const brief = (name: string, override?: string, analysis = true) =>
    makeBrief(library.references, name, 'Dashboard photography', s, override, analysis)
  assert.equal(brief('').matches.length, 1)
  assert.equal(brief('').origin, 'Workspace default')
  assert.match(brief('').text, /Borrow Typography/)
  assert.match(brief('Product UI').text, /Background patterns/)
  assert.doesNotMatch(brief('Product UI').text, /Wildland/)
  assert.equal(brief('Product UI', 'MASTER').origin, 'One-time choice')
  // Picks from another project wait to be chosen, even when their direction is.
  assert.doesNotMatch(brief('Product UI', 'MASTER').text, /Wildland/)
  assert.match(brief('Product UI', 'MASTER').text, /Ledger/)
  assert.doesNotMatch(brief('Product UI', 'MASTER').text, /Tidal Research/)
  assert.equal(brief('Product UI').origin, 'Project setting')
  assert.throws(() => brief('Product UI', 'ghost'), /Choose a direction/)
  assert.deepEqual(
    brief('Product UI', 'Master', false).matches.map((m) => m.id),
    brief('Product UI', 'Master').matches.map((m) => m.id),
  )
  assert.doesNotMatch(brief('Product UI', 'Master', false).text, /Observation —|Palette —/)
  assert.doesNotMatch(brief('').text, /Keep the title legible/)
  library.references.find((r) => r.id === 'example-wilder')!.note = 'Use the type scale.'
  assert.match(brief('', 'Master', false).text, /Designer note — Use the type scale./)
  assert.throws(() => validateSettings({ ...s, defaultId: 'oops' }, library))
  assert.throws(() =>
    validateSettings(
      {
        ...s,
        directions: [...s.directions, { ...s.directions[0], name: 'house STYLE', id: 'new' }],
      },
      library,
    ),
  )
  s.directions[0].picks.push({ id: 'invalid', focus: [] })
  assert.throws(() => validateSettings(s, library))
  assert.deepEqual(currentSettings(s, { projects: [], references: [] }).directions[0].picks, [])
})
test('a first direction still called Master reads as House style, and prompts can use either name', () => {
  const library = examples()
  const first = (name: string, others: string[] = []) => {
    const s = initialSettings()
    s.directions[0].name = name
    for (const [i, name] of others.entries())
      s.directions.push({ id: 'other-' + i, name, prefer: '', avoid: '', picks: [] })
    return currentSettings(s, library)
  }
  const saved = first('Master')
  assert.equal(saved.directions[0].name, 'House style')
  for (const name of ['Master', 'master', 'house style'])
    assert.equal(resolveDirection(saved, '', name).direction.id, 'master')
  // A name someone chose is left alone, and the old one finds nothing.
  assert.equal(first('Editorial').directions[0].name, 'Editorial')
  assert.throws(() => resolveDirection(first('Editorial'), '', 'Master'), /Choose a direction/)
  assert.equal(first('Master', ['House Style']).directions[0].name, 'Master')
  const both = first('House style', ['Master'])
  assert.equal(resolveDirection(both, '', 'Master').direction.id, 'other-0')
})
test('memory accepts explicit, bounded decisions and leaves older directions empty', () => {
  const library = examples()
  const settings = initialSettings()
  const direction = settings.directions[0]
  assert.equal(currentSettings(settings, library).directions[0].decisions, undefined)
  for (const invalid of [
    [''],
    ['line\nbreak'],
    ['One', ' ONE '],
    ['x'.repeat(181)],
    Array.from({ length: 9 }, (_, i) => String(i)),
  ]) {
    direction.decisions = invalid
    assert.throws(() => validateSettings(settings, library))
  }
  direction.decisions = ['  Keep the original crop.  ']
  const saved = validateSettings(settings, library)
  assert.deepEqual(saved.directions[0].decisions, ['Keep the original crop.'])
  assert.match(makeBrief([], '', 'Gallery', saved, undefined, false).text, /Keep the original crop/)
})
test('settings persist, references work without projects and stale edits cannot win', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'directions-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = localStore(dir)
  db.clearExamples!()
  const lib = await db.list()
  const s = initialSettings()
  s.revision++
  s.directions[0].picks.push({ id: starters[0].id, focus: ['Layout'] })
  await db.saveSettings(validateSettings(s, lib))
  await assert.rejects(db.saveSettings(s), /changed elsewhere/)
  const stored = currentSettings(await localStore(dir).settings(), lib)
  const brief = makeBrief([], '', 'Landing', stored)
  assert.match(brief.text, /Forma Studio/)
  assert.match(brief.text, /Palette —/)
  assert.match(brief.text, /Borrow Layout/)
})
test('museum search and image retrieval reject restricted works and arbitrary image paths', async (t) => {
  const row = {
    id: 42,
    title: 'Composition',
    artist_title: null,
    image_id: '119dba14-acf2-cdcd-e9e6-b9cd38bc3aad',
    is_public_domain: true,
  }
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url)
    return Response.json({
      data: url.includes('search?')
        ? [
            row,
            { ...row, id: 43, is_public_domain: false },
            { ...row, id: 44, image_id: '../other' },
          ]
        : { ...row, is_public_domain: false },
    })
  })
  const hits = await searchArt('poster & type')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].source, 'https://www.artic.edu/artworks/42')
  assert.equal(new URL(requests[0]).searchParams.get('q'), 'poster & type')
  await assert.rejects(artwork('43'), /unavailable/)
  assert.equal(requests.length, 2)
})

test('project changes preserve direction and upload links on rename and move references safely', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'slo-project-'))
  try {
    const db = localStore(folder)
    const raw = initialSettings()
    raw.revision = 1
    raw.assignments = [{ project: 'Studio site', directionId: raw.defaultId }]
    await db.saveSettings(raw)
    const key = await invite(db, { project: 'Studio site', note: '', source: '' })
    const before = await db.list()
    await db.changeProject('Studio site', 'New studio', null)
    assert.equal((await ticket(db, key)).project, 'New studio')
    assert.deepEqual(((await db.settings()) as typeof raw).assignments, [
      { project: 'New studio', directionId: raw.defaultId },
    ])
    await assert.rejects(db.changeProject('New studio', null, null))
    await assert.rejects(db.changeProject('New studio', 'Product UI', null))
    await db.changeProject('New studio', null, 'Product UI')
    const after = await db.list()
    assert.equal(after.references.length, before.references.length)
    assert.ok(after.references.every((r) => after.projects.includes(r.project)))
    assert.deepEqual(((await db.settings()) as typeof raw).assignments, [])
    await assert.rejects(ticket(db, key))
    await db.addProject('Empty')
    await db.changeProject('Empty', null, null)
    assert.deepEqual((await db.list()).projects, after.projects)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('Unfiled is created on demand and a stale confirmation cannot erase new references', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'slo-unfiled-'))
  try {
    const db = localStore(folder)
    const ids = (await db.list()).references.map((r) => r.id)
    for (const project of (await db.list()).projects)
      await db.changeProject(project, null, 'Unfiled', { keep: true })
    assert.deepEqual((await db.list()).projects, ['Unfiled'])
    await assert.rejects(db.changeProject('Unfiled', null, null, { confirmedIds: ids.slice(1) }))
    assert.deepEqual(
      (await db.list()).references.map((r) => r.id),
      ids,
    )
    await db.changeProject('Unfiled', null, null, { confirmedIds: ids })
    assert.deepEqual(await db.list(), { projects: [], references: [] })
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
