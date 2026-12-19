import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { localStore } from '../src/lib/local'
import { setupProgress } from '../src/lib/setup'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('setup keys follow library identity across restarts and remain separate from Directions', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'slopless-setup-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const store = localStore(folder)
  assert.ok(store.setupScope)
  assert.equal(localStore(folder).setupScope, store.setupScope)
  assert.notEqual(localStore(join(folder, 'other')).setupScope, store.setupScope)
  assert.equal(await store.settings(), null)
})
test('setup uses personal references and the current default Direction, independently of names and revisions', () => {
  const { references } = examples()
  const settings = initialSettings()
  const master = settings.directions[0]
  settings.revision = 8
  master.name = 'Brand'
  master.prefer = '  '
  const progress = () => setupProgress(references, settings, false)
  assert.equal(progress().count, 0)
  for (const data of [
    { avoid: 'Tiny labels' },
    { prefer: 'Warm neutrals' },
    { decisions: ['Keep logo'] },
    { picks: [{ id: references[0].id, focus: [] }] },
  ]) {
    settings.directions[0] = { ...master, ...data }
    assert.deepEqual(progress().steps, [false, true, false])
  }
  settings.directions.push({ ...master, id: 'draft', name: 'Other' })
  settings.defaultId = 'draft'
  references.push({ ...references[0], example: undefined, id: 'personal' })
  assert.deepEqual(progress().steps, [true, false, false])
  references.pop()
  assert.deepEqual(setupProgress(references, settings, true).steps, [false, false, true])
})
