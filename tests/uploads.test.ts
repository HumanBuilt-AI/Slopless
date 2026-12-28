import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cloudStore } from '../src/lib/cloud'
import { localStore } from '../src/lib/local'
import { alreadySaved, type Reference } from '../src/lib/model'

const saved = (changes: Partial<Reference>): Reference => ({
  id: 'one',
  project: 'Characters',
  title: 'Hero',
  note: '',
  source: '',
  tags: [],
  description: '',
  starred: false,
  created: '2026-12-24T00:00:00.000Z',
  colors: ['#FFFFFF'],
  width: 10,
  height: 10,
  method: 'local',
  ...changes,
})

test('a file name is saved once per project, whatever its title', () => {
  const refs = [saved({ title: 'Renamed later', file: 'hero.png' })]
  assert.equal(alreadySaved(refs, 'Characters', 'Hero.PNG'), true)
  assert.equal(alreadySaved(refs, 'characters', 'hero.png'), true)
  assert.equal(alreadySaved(refs, 'Villains', 'hero.png'), false)
  assert.equal(alreadySaved(refs, 'Characters', 'hero.mp4'), false)
  assert.equal(alreadySaved(refs, 'Characters', 'Renamed later.png'), false)
})
test('older references match by title, but examples and pasted screenshots never match', () => {
  assert.equal(alreadySaved([saved({})], 'Characters', 'hero.jpeg'), true)
  assert.equal(alreadySaved([saved({})], 'Characters', 'hero.gif'), false)
  assert.equal(alreadySaved([saved({ example: 'forma' })], 'Characters', 'hero.png'), false)
  assert.equal(alreadySaved([saved({ title: 'image' })], 'Characters', 'image.png'), false)
})
test('an existing local library gains clips without losing references', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const old = new DatabaseSync(join(dir, 'library.sqlite'))
  old.exec(`CREATE TABLE settings(name TEXT PRIMARY KEY, value TEXT);
    INSERT INTO settings VALUES('introduced','yes');
    CREATE TABLE projects(name TEXT COLLATE NOCASE PRIMARY KEY);
    INSERT INTO projects VALUES('Characters');
    CREATE TABLE refs(id TEXT PRIMARY KEY,meta TEXT, image BLOB);`)
  old
    .prepare('INSERT INTO refs VALUES(?,?,?)')
    .run('one', JSON.stringify(saved({})), Buffer.from('still'))
  old.close()
  const db = localStore(dir)
  const clip = saved({ id: 'two', file: 'walk.mp4', clip: 'mp4' })
  await db.create(clip, Buffer.from('poster'), Buffer.from('movie'))
  assert.equal(String(await db.clip!(clip)), 'movie')
  assert.equal(String(await db.image(clip)), 'poster')
  assert.equal(String(await db.image(saved({}))), 'still')
  await assert.rejects(db.clip!(saved({})), /unavailable/)
})
test('hosted clips must be in storage before saving, and deletion removes them', async (t) => {
  const url = 'https://clips.invalid'
  const claims = { sub: 'user-1', iss: url + '/auth/v1' }
  const token = `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`
  let uploaded = false
  let removed: string[] = []
  const rows: { meta: Reference }[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    const { pathname } = new URL(req.url)
    if (pathname === '/auth/v1/user') return Response.json({ id: 'user-1', aud: 'authenticated' })
    if (pathname === '/storage/v1/object/info/slopless/user-1/two.mp4') {
      return uploaded
        ? Response.json({ id: '1', name: 'two.mp4' })
        : Response.json({ error: 'not_found', message: 'Object not found' }, { status: 404 })
    }
    if (pathname === '/storage/v1/object/slopless' && req.method === 'DELETE') {
      removed = (await req.json()).prefixes
      return Response.json([])
    }
    if (pathname === '/storage/v1/object/slopless/user-1/two.jpg')
      return Response.json({ Id: '1', Key: 'slopless/user-1/two.jpg' })
    if (pathname === '/rest/v1/slo_refs') {
      if (req.method === 'POST') rows.push(await req.json())
      return new Response(null, { status: 201 })
    }
    throw Error('Unexpected request ' + req.method + ' ' + pathname)
  })
  const store = await cloudStore(url, 'key', token, false)
  const clip = saved({ id: 'two', file: 'walk.mp4', clip: 'mp4' })
  await assert.rejects(store.create(clip, Buffer.from('poster')), /did not finish uploading/)
  assert.equal(rows.length, 0)
  uploaded = true
  await store.create(clip, Buffer.from('poster'))
  assert.equal(rows[0].meta.clip, 'mp4')
  assert.equal(rows[0].meta.file, 'walk.mp4')
  await store.remove(clip)
  assert.deepEqual(removed, ['user-1/two.jpg', 'user-1/two.gif', 'user-1/two.mp4'])
})

test('hosted originals use only the signed-in member folder and clean up on save failure', async (t) => {
  const url = 'https://originals.invalid'
  const id = '10000000-0000-4000-8000-000000000001'
  const claims = { sub: 'member', iss: url + '/auth/v1' }
  const token = 'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.x'
  const reference = saved({ id, original: 'png' })
  const files = new Map<string, Buffer>()
  let fail = false
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    const path = new URL(req.url).pathname
    if (path === '/auth/v1/user') return Response.json({ id: 'member', aud: 'authenticated' })
    if (path === '/rest/v1/slo_refs') {
      if (req.method === 'POST') assert.equal((await req.json()).meta.original, 'png')
      return fail
        ? Response.json({ message: 'temporary error' }, { status: 400 })
        : new Response(null, { status: 201 })
    }
    const key = path.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?/, '')
    if (req.method === 'DELETE') {
      for (const prefix of (await req.json()).prefixes) files.delete(key + '/' + prefix)
      return Response.json([])
    }
    if (req.method === 'POST') {
      files.set(key, Buffer.from(await req.arrayBuffer()))
      return Response.json({ Id: id, Key: key })
    }
    return new Response(new Uint8Array(files.get(key)!))
  })
  const old = process.env.SLOPLESS_ORIGINALS
  t.after(() => {
    if (old === undefined) delete process.env.SLOPLESS_ORIGINALS
    else process.env.SLOPLESS_ORIGINALS = old
  })
  delete process.env.SLOPLESS_ORIGINALS
  assert.equal((await cloudStore(url, 'key', token, false)).original, undefined)
  process.env.SLOPLESS_ORIGINALS = '1'
  const store = await cloudStore(url, 'key', token, false)
  const create = () =>
    store.create(reference, Buffer.from('preview'), undefined, Buffer.from('source'))
  await create()
  assert.ok(files.has('slopless-originals/member/' + id + '.bin'))
  assert.equal(String(await store.original!(reference)), 'source')
  await store.remove(reference)
  assert.equal(files.size, 0)
  fail = true
  await assert.rejects(create)
  assert.equal(files.size, 0)
})
