import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { editLayout, interpret, editContext } from '../src/lib/studio-edits'
import { lineAt, type Layout } from '../src/lib/studio'
import { directEdit } from '../src/lib/studio-director'
import { simulateBudget } from './spending-fixture'

function fixture(): Layout {
  const copy = ['Subscriptions up to', '40% off', 'through January 2027']
  return {
    copy,
    boards: [0, 1].map((n) => ({
      width: 1080,
      height: 1350,
      logo: 'logo',
      mark: { x: 80, y: 1, size: 18 },
      art: { kind: 'asset', id: 'private-' + n },
      paper: '#ffffff',
      lines: copy.map((_, i) => ({ ...lineAt(i, 1080, 1350), size: i === 1 ? 160 : 50 })),
    })),
  }
}

test('compound edits and follow-ups bind to the offer and preserve the source', () => {
  const doc = fixture()
  const steps = interpret('Make the 40% 10% bigger and move it up 3%', doc, 0, 1)
  assert.deepEqual(
    steps.map((x) => x.layer),
    [2, 2],
  )
  const next = editLayout(doc, 0, false, steps)
  assert.equal(next.boards[0].lines[1].size, 176)
  assert.equal(next.boards[0].lines[1].y, 23)
  assert.equal(doc.boards[0].lines[1].size, 160)
  assert.deepEqual(next.boards[1], doc.boards[1])
  assert.deepEqual(next.copy, doc.copy)
  assert.equal(interpret('Make the 40% bigger', doc, 0, 1)[0].layer, 2)
  assert.equal(interpret('Move it left', next, 0, steps.at(-1)!.layer)[0].layer, 2)
})

test('shared copy, all-poster styling and independent logos are explicit', () => {
  const doc = fixture()
  const next = editLayout(
    doc,
    1,
    true,
    interpret('Make the date cream and give the logo more breathing room', doc, 1, 3),
  )
  for (const b of next.boards) {
    assert.equal(b.lines[2].color, '#fff6dc')
    assert.equal(b.mark.x, 74)
    assert.equal(b.mark.y, 8)
  }
  const replaced = editLayout(
    next,
    0,
    false,
    interpret('Replace “January” with “February”', next, 0, 1),
  )
  assert.equal(replaced.copy[2], 'through February 2027')
  assert.deepEqual(replaced.boards, next.boards)
})

test('reject ambiguous, unsafe and unavailable edits as a unit', () => {
  const doc = fixture()
  doc.boards[1].logo = ''
  assert.throws(
    () =>
      editLayout(
        doc,
        0,
        true,
        interpret('Make the offer bigger and move the logo left', doc, 0, 1),
      ),
    /separate logo/,
  )
  assert.equal(doc.boards[0].lines[1].size, 160)
  for (const step of [
    { property: 'art', value: 'image' },
    { property: 'font', value: 'unknown' },
    { property: 'color', value: 'url(x)' },
    { property: 'dy', value: -150 },
    { property: 'scale', value: 8 },
    { property: 'size', value: 1, layer: 8 },
  ]) {
    assert.throws(() => editLayout(doc, 0, false, [{ layer: 1, ...step }]))
  }
  assert.throws(() => interpret('Make the offer bigger and erase the photo', doc, 0, 1))
  doc.copy.push('30% off')
  assert.throws(() => interpret('Make the offer bigger', doc, 0, 1), /line number/)
})

test('one budgeted vision request sees only the poster preview and bounded editing context', async (t) => {
  const budget = simulateBudget(t)
  const before = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'mock'
  t.after(() => {
    if (before) process.env.OPENAI_API_KEY = before
    else delete process.env.OPENAI_API_KEY
  })
  const doc = fixture()
  const context = editContext(
    doc,
    0,
    2,
    'Move it below the leaves',
    ['oldest', 'a', 'b', 'c'],
    false,
  )
  assert.deepEqual(context.previous, ['a', 'b', 'c'])
  const preview = (
    await sharp({ create: { width: 120, height: 150, channels: 3, background: '#aabbcc' } })
      .jpeg()
      .toBuffer()
  ).toString('base64')
  const step = { layer: 2, property: 'y', value: 70 }
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls++
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    const body = JSON.parse(String(init.body))
    assert.equal(body.store, false)
    assert.ok(!JSON.stringify(body).includes('private-'))
    assert.ok(body.input[0].content[1].image_url.endsWith(preview))
    return Response.json({
      object: 'response',
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ message: 'Moved the offer.', edits: [step] }),
              annotations: [],
            },
          ],
        },
      ],
    })
  })
  const signal = new AbortController().signal
  await assert.rejects(directEdit({ ...context, preview: 'not an image' }, signal))
  assert.equal(budget.mock.callCount(), 0)
  const response = await directEdit({ ...context, preview }, signal)
  assert.deepEqual(response.edits, [step])
  assert.equal(calls, 1)
  assert.equal(budget.mock.callCount(), 1)
  assert.equal(editLayout(doc, 0, false, response.edits).boards[0].lines[1].y, 70)
})
