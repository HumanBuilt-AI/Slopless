import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import sharp from 'sharp'
import { makeBrief } from '../src/lib/brief'
import { initialSettings } from '../src/lib/directions'
import type { Reference } from '../src/lib/model'
import type { Store } from '../src/lib/store'
import { createSloplessServer } from '../src/mcp/server'
import { reviewDesign } from '../src/mcp/review'

const project = 'Cola'
const task = 'Printable letter poster for the cherry can launch'
const ref = (id: string, title: string, extra: Partial<Reference> = {}): Reference => ({
  id,
  title,
  project,
  created: '2026-01-01',
  note: '',
  description: '',
  source: '',
  tags: [],
  colors: [],
  width: 900,
  height: 900,
  starred: false,
  method: 'local',
  ...extra,
})
const library = [
  ref('logo', 'Cola logo', { logo: true }),
  ref('can', 'Cherry can', { note: 'Keep the oversized fruit.' }),
  ref('van', 'Delivery van'),
]

async function connect(t: TestContext, references: Reference[], name = 'critique-test') {
  const picture = await sharp({
    create: { width: 90, height: 90, channels: 3, background: 'crimson' },
  })
    .jpeg()
    .toBuffer()
  const settings = initialSettings()
  settings.directions[0] = {
    ...settings.directions[0],
    prefer: 'Playful lettering',
    avoid: 'Default type',
    decisions: ['The tilt is deliberate'],
  }
  const store = {
    kind: 'hosted',
    list: async () => ({ projects: [project], references }),
    settings: async () => settings,
    image: async () => picture,
    fileCheckPass: () => 'pass',
  } as unknown as Store
  const server = createSloplessServer(store, 'https://slopless.example')
  const client = new Client({ name, version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  t.after(() => Promise.all([client.close(), server.close()]))
  await server.connect(left)
  await client.connect(right)
  return async (tool: string, args: object) =>
    CallToolResultSchema.parse(await client.callTool({ name: tool, arguments: { ...args } }))
}
type Result = Awaited<ReturnType<Awaited<ReturnType<typeof connect>>>>
const textOf = (r: Result) => (r.content[0].type === 'text' ? r.content[0].text : '')
// Follow the prompt exactly as an agent would have to.
const reviewerArgs = (brief: string) =>
  JSON.parse(/get_critique_brief with (\{.*\}) and follow/.exec(brief)![1])

test('a design brief hands a fresh reviewer the same references and none of the designer’s words', async (t) => {
  const call = await connect(t, library)
  const brief = await call('get_design_brief', { task, project })
  const text = textOf(brief)
  assert.match(text, /regular subagent, not a fork/)
  assert.match(text, /fork_turns set to "none"/)
  assert.match(text, /word for word, including anything you disagree with/)
  assert.match(text, /check_finished_file/)

  const critique = await call('get_critique_brief', reviewerArgs(text))
  assert.ok(!critique.isError, textOf(critique))
  const rules = textOf(critique)
  assert.match(rules, /If you did make it.*stop here/)
  assert.match(rules, /No notes is a normal result/)
  assert.match(rules, /Printable letter poster/)
  assert.match(rules, /Favor — Playful lettering\nAvoid — Default type/)
  assert.match(rules, /The tilt is deliberate/)
  assert.match(rules, /Designer note — Keep the oversized fruit/)
  assert.match(rules, /Cola logo[^\n]*\nThe brand’s approved logo/)
  // The van never matched, and the reviewer is not told to measure the file or run a subagent.
  assert.doesNotMatch(rules, /Delivery van|Record its trim size|fork_turns/)
  assert.equal(critique.content.filter((c) => c.type === 'image').length, 2)
  const { level, critique_text } = critique.structuredContent as Record<string, string>
  assert.deepEqual([level, critique_text], ['second opinion', rules])
})

test('project previews stand in when only the logo matched', async (t) => {
  const call = await connect(t, [library[0], library[2]])
  const args = reviewerArgs(textOf(await call('get_design_brief', { task, project })))
  assert.equal(args.reference_ids, undefined)
  const rules = textOf(await call('get_critique_brief', args))
  assert.match(rules, /Delivery van[^\n]*\nFrom the same project\. It may not be relevant/)
})

test('Codex receives the critique images beside the text', async (t) => {
  const call = await connect(t, library, 'codex-mcp-client')
  const result = await call('get_critique_brief', { task, project })
  assert.equal(result.structuredContent, undefined)
  assert.match(textOf(result), /critique_text/)
  assert.ok(result.content.some((c) => c.type === 'image'))
})

test('a screen task is not told to measure bleed', async (t) => {
  const call = await connect(t, library)
  const text = textOf(await call('get_design_brief', { task: 'Cherry can landing page', project }))
  assert.match(text, /Second opinion/)
  assert.doesNotMatch(text, /check_finished_file/)
})

test('an agent’s own review never reads as an inspection by Slopless', () => {
  const result = reviewDesign({ task, revision: 'first', evidence: [] })
  assert.equal(result.level, 'self-reviewed')
  assert.match(result.source, /Slopless did not see the design/)
})

test('a copied prompt asks for the fresh reviewer in the person’s own words', () => {
  const brief = makeBrief(library, project, task)
  assert.match(brief.prompt('hosted'), /start one fresh subagent for the second opinion/)
  assert.doesNotMatch(brief.prompt('hosted', 'test'), /subagent/)
})
