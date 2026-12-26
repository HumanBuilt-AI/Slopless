import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { titleFor, type BriefInput } from '../src/lib/briefs'
import { localStore } from '../src/lib/local'

const draft = (project: string): BriefInput => ({
  id: randomUUID(),
  project,
  title: 'Menu',
  task: 'Menu',
  text: 'First version',
  direction: 'Master',
  images: [{ id: 'example-forma', title: 'Forma Studio', preview: false }],
  choices: { override: '', mode: 'auto', selected: [], excluded: [] },
})

test('saved briefs keep their date, follow their project and leave with it', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'slo-briefs-'))
  try {
    const db = localStore(folder)
    await db.addProject('Pizza')
    const brief = draft('Pizza')
    const first = await db.saveBrief(brief)
    const second = await db.saveBrief({ ...brief, text: 'Second version' })
    assert.equal(second.created, first.created)
    assert.equal((await db.brief(brief.id)).text, 'Second version')
    const listed = (await db.briefs())!
    assert.equal(listed.length, 1)
    assert.ok(!('text' in listed[0]))
    await db.renameBrief(brief.id, 'Dinner menu')
    await db.changeProject('Pizza', 'Pizzeria', null)
    assert.equal((await db.brief(brief.id)).project, 'Pizzeria')
    assert.equal((await db.brief(brief.id)).title, 'Dinner menu')
    await db.changeProject('Pizzeria', null, 'Studio site')
    assert.equal((await db.brief(brief.id)).project, 'Studio site')
    await db.addProject('Short lived')
    const other = await db.saveBrief(draft('Short lived'))
    await db.changeProject('Short lived', null, null)
    await assert.rejects(db.brief(other.id), /no longer exists/)
    await assert.rejects(db.saveBrief(draft('Short lived')))
    // Clearing the examples keeps a project that still holds a brief.
    db.clearExamples!()
    assert.ok((await db.list()).projects.includes('Studio site'))
    await db.removeBrief(brief.id)
    assert.deepEqual(await db.briefs(), [])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('a hosted library without the briefs table still loads', async (t) => {
  const { cloudStore } = await import('../src/lib/cloud')
  const url = 'https://auth.invalid'
  const id = '10000000-0000-4000-8000-000000000001'
  const claims = Buffer.from(JSON.stringify({ sub: id, iss: url + '/auth/v1' }))
  let code = 'PGRST205'
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) =>
    String(input instanceof Request ? input.url : input).includes('/auth/')
      ? Response.json({ id, email: 'alex@example.invalid' })
      : Response.json({ code, message: 'test' }, { status: 404 }),
  )
  const store = await cloudStore(url, 'key', 't.' + claims.toString('base64url') + '.s', false)
  assert.equal(await store.briefs(), null)
  code = '42501'
  await assert.rejects(store.briefs())
})

test('a brief is named after the first line of its task', () => {
  assert.equal(titleFor('  A menu\nwith prices '), 'A menu')
  assert.equal(titleFor('x'.repeat(200)).length, 100)
})
