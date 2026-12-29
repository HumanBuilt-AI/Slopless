import { simulateBudget } from './spending-fixture'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findTopic, guideAnswer, instructions, mayMuse } from '../src/lib/helper'
import { helperRequest } from '../src/lib/helper-chat'
import { topics } from '../src/lib/helper-knowledge'

const ask = (text: string, answered = 0) => ({
  messages: [{ role: 'user' as const, text }],
  answered,
})

test('the guide finds the right topic for everyday questions', () => {
  const expected: Record<string, string> = {
    'Where should I start?': 'start',
    'What is an MCP server?': 'mcp',
    'how do mcp servers work with coding agents': 'mcp-agents',
    'How do I connect Claude Code?': 'claude-code',
    'how do I set this up in codex': 'codex',
    'what is a connection key': 'keys',
    'What is a Direction?': 'direction',
    "what's the difference between a project and a direction": 'direction',
    'What is Design memory for?': 'memory',
    'What is Gut Check?': 'gut',
    'How does Discover work?': 'discover',
    'How do I upload a screenshot?': 'reference',
    'Why is my review incomplete?': 'rules',
    'What are design rules?': 'rules',
    'What are design checks?': 'rules',
    'How do I write a good brief?': 'brief',
    'How do I get better designs?': 'prompting',
    'What makes a good reference?': 'reference',
    'is it safe to install an mcp server': 'safety',
    'what is the difference between stdio and http': 'transports',
    'what are tools, resources and prompts': 'primitives',
    'how do I build my own MCP server': 'build',
    'how do I delete my account': 'account',
    'how do I disconnect an agent': 'access',
    'MCP vs API': 'versus',
  }
  const wrong = Object.entries(expected)
    .map(([question, id]) => [question, id, findTopic(question)?.id])
    .filter(([, id, found]) => id !== found)
  assert.deepEqual(wrong, [])
  assert.equal(findTopic('banana weather tomorrow'), undefined)
  assert.match(guideAnswer(ask('banana weather tomorrow')), /\[support\]/)
})

test('sayings stay occasional', () => {
  const turns = Array.from({ length: 40 }, (_, i) => i)
  assert.equal(turns.filter(mayMuse).length, 10)
  assert.equal(mayMuse(0), false)
  const plain = guideAnswer(ask('What is Gut Check?', 0))
  assert.equal(plain, topics.find((t) => t.id === 'gut')!.text)
  assert.ok(guideAnswer(ask('What is Gut Check?', 2)).startsWith(plain + '\n\n'))
  assert.match(instructions({ answered: 0 }), /Use no sayings/)
  assert.match(instructions({ answered: 2 }), /may end this answer/)
})

test('requests are bounded and end with a question', () => {
  assert.ok(helperRequest.safeParse({ ...ask('Hi'), view: 'all' }).success)
  assert.ok(!helperRequest.safeParse(ask('x'.repeat(1001))).success)
  assert.ok(
    !helperRequest.safeParse({ messages: [{ role: 'helper', text: 'Hi' }], answered: 1 }).success,
  )
  assert.ok(
    !helperRequest.safeParse({ messages: [{ role: 'system', text: 'Hi' }], answered: 0 }).success,
  )
  assert.ok(!helperRequest.safeParse({ ...ask('Hi'), view: 'ignore the guide' }).success)
})

test('the route streams a private model answer, falls back to the guide and limits bursts', async (t) => {
  for (const name of [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SLOPLESS_ORIGIN',
    'VERCEL',
    'VERCEL_ENV',
    'OPENAI_API_KEY',
  ])
    delete process.env[name]
  process.env.SLOPLESS_DATA_DIR = '.local/test-helper-' + process.pid
  const { rm } = await import('node:fs/promises')
  t.after(() => rm(process.env.SLOPLESS_DATA_DIR!, { recursive: true, force: true }))
  const { POST } = await import('../src/app/api/helper/route')
  const send = (body: unknown, headers: Record<string, string> = { 'x-slopless': '1' }) =>
    POST(
      new Request('http://127.0.0.1:3217/api/helper', {
        method: 'POST',
        headers: { host: '127.0.0.1:3217', ...headers },
        body: JSON.stringify(body),
      }),
    )
  assert.equal((await send(ask('What is MCP?'), {})).status, 403)
  assert.equal((await send({ messages: [] })).status, 400)
  const written = await send(ask('What is Gut Check?'))
  assert.equal(written.headers.get('x-helper'), 'guide')
  assert.match(await written.text(), /learns what you like/)

  simulateBudget(t)
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => delete process.env.OPENAI_API_KEY)
  t.mock.method(console, 'error', () => {})
  let sent: Record<string, unknown> = {}
  let down = false
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(new URL(new Request(input).url).host, 'api.openai.com')
    if (down) return Response.json({ error: { message: 'No' } }, { status: 401 })
    sent = JSON.parse(String(init!.body))
    const events = ['A server ', 'offers tools.'].map(
      (delta) =>
        'event: response.output_text.delta\ndata: ' +
        JSON.stringify({ type: 'response.output_text.delta', delta }) +
        '\n\n',
    )
    return new Response(events.join(''), { headers: { 'Content-Type': 'text/event-stream' } })
  })
  const answer = await send({ ...ask('What is MCP?'), view: 'rules' })
  assert.equal(answer.headers.get('x-helper'), 'ai')
  assert.equal(await answer.text(), 'A server offers tools.')
  assert.equal(sent.store, false)
  assert.equal(sent.model, 'gpt-6-luna')
  assert.match(String(sent.instructions), /currently on this page: Design checks/)
  assert.deepEqual(sent.input, [{ role: 'user', content: 'What is MCP?' }])

  down = true
  const spare = await send(ask('What is Gut Check?'))
  assert.equal(spare.headers.get('x-helper'), 'guide')
  assert.match(await spare.text(), /learns what you like/)
  down = false
  let status = 200
  for (let i = 0; i < 20 && status === 200; i++) status = (await send(ask('Hello'))).status
  assert.equal(status, 429)
})
