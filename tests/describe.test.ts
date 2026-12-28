import { simulateBudget } from './spending-fixture'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { POST } from '../src/app/api/library/route'
import { makeBrief } from '../src/lib/brief'
import { describe } from '../src/lib/images'
import { localStore } from '../src/lib/local'
import { measuredOnly, type Reference } from '../src/lib/model'
import { demoImage } from '../src/lib/store'

const seen = {
  subject: 'Open kraft box of pea shoot seeds.',
  composition: 'Overhead crop with the instruction card leading.',
  light: 'Warm, low window light from the left.',
  materials: 'Uncoated kraft card with slightly worn green ink.',
  type: 'Condensed, uneven sans capitals beside a sturdy slab serif.',
  color: 'Deep olive on tan, with one red pen circle.',
  mood: 'Handmade and patient.',
  borrow: 'The imperfect one-color printing. The box itself is only for this product.',
  tags: ['packaging', 'kraft'],
}
function openai(t: TestContext, answer: () => object | null) {
  simulateBudget(t)
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => delete process.env.OPENAI_API_KEY)
  t.mock.method(console, 'error', () => {})
  const sent: Record<string, any>[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(new URL(new Request(input).url).host, 'api.openai.com')
    sent.push(JSON.parse(String(init!.body)))
    const body = answer()
    if (!body) return Response.json({ error: { message: 'No' } }, { status: 400 })
    return Response.json({
      id: 'r',
      object: 'response',
      status: 'completed',
      output: [
        {
          type: 'message',
          id: 'm',
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text: JSON.stringify(body), annotations: [] }],
        },
      ],
    })
  })
  return sent
}

test('a description covers what a designer can use and leaves out empty aspects', async (t) => {
  const sent = openai(t, () => ({ ...seen, light: ' ', mood: 'Calm '.repeat(80) }))
  const { info } = await describe(await demoImage('offset'), true)
  assert.equal(info.method, 'visual')
  assert.match(info.description, /^Subject: Open kraft box/)
  assert.match(info.description, /\nMaterials: Uncoated kraft/)
  assert.match(info.description, /\nWorth borrowing: The imperfect/)
  assert.doesNotMatch(info.description, /Light:|% /)
  assert.ok(info.description.split('\n').every((line) => line.length <= 200))
  assert.deepEqual(info.tags, seen.tags)
  assert.equal(sent[0].model, 'gpt-6-luna')
  assert.equal(sent[0].store, false)
  assert.equal(sent[0].text.format.strict, true)
})
test('briefs say when an image was only measured and use a real description everywhere', async () => {
  const { info } = await describe(await demoImage('offset'), false)
  assert.ok(measuredOnly(info))
  const ref = (id: string, title: string, description: string): Reference => ({
    ...info,
    id,
    title,
    description,
    project: 'Garden',
    note: '',
    source: '',
    tags: [],
    starred: false,
    created: '2026-12-26T00:00:00.000Z',
  })
  const refs = [
    ref('a', 'Seed poster', info.description),
    ref('b', 'Box', 'Light: Warm window light.\nMood: Patient.'),
  ]
  const text = makeBrief(refs, 'Garden', 'seed poster').text
  assert.doesNotMatch(text, /light areas/)
  assert.match(text, /Observation — None yet\. Only its colors were measured/)
  // The second image is a preview, not a match.
  assert.match(text, /Observation — Light: Warm window light\. Mood: Patient\./)
  assert.doesNotMatch(
    makeBrief(refs, 'Garden', 'seed poster', undefined, undefined, false).text,
    /Observation —/,
  )
})
test('a saved image can be described and redone, without losing its tags or a written observation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-test-'))
  process.env.SLOPLESS_DATA_DIR = dir
  t.after(() => {
    delete process.env.SLOPLESS_DATA_DIR
    rmSync(dir, { force: true, recursive: true })
  })
  let answer: object | null = null
  const sent = openai(t, () => answer)
  const store = localStore(dir)
  await store.addProject('Garden')
  const { info, data } = await describe(await demoImage('offset'), false)
  const saved: Reference = {
    ...info,
    id: 'one',
    title: 'Box',
    project: 'Garden',
    note: 'Mine',
    source: '',
    tags: ['seeds'],
    starred: true,
    created: '2026-12-26T00:00:00.000Z',
  }
  await store.create(saved, data)
  const send = (replace?: string) =>
    POST(
      new Request('http://127.0.0.1:3000/api/library', {
        method: 'POST',
        headers: {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
          'x-slopless': '1',
        },
        body: JSON.stringify({ action: 'describe', id: 'one', replace }),
      }),
    )
  const current = async () => (await store.list()).references.find((r) => r.id === 'one')!
  assert.equal((await send()).status, 502)
  assert.deepEqual(await current(), saved)
  answer = seen
  const response = await send()
  assert.equal(response.status, 200, await response.clone().text())
  const next = await current()
  assert.match(next.description, /Light: Warm, low window light/)
  assert.deepEqual(next.tags, ['seeds', ...seen.tags])
  assert.deepEqual([next.method, next.note, next.starred], ['visual', 'Mine', true])
  assert.deepEqual(next.colors, saved.colors)
  assert.equal((await send()).status, 409)
  assert.equal((await send('Text seen before an edit')).status, 409)
  answer = { ...seen, light: 'Low evening sun.' }
  assert.equal((await send(next.description)).status, 200)
  assert.match((await current()).description, /Light: Low evening sun/)
  assert.equal((await current()).note, 'Mine')
  assert.equal(sent.length, 3)
})
