import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import sharp from 'sharp'
import { makeBrief } from '../src/lib/brief'
import { initialSettings } from '../src/lib/directions'
import type { Reference } from '../src/lib/model'
import type { Store } from '../src/lib/store'
import { createSloplessServer } from '../src/mcp/server'

const project = 'Teenage Engineering'
const task = 'An instaagram ad for an AI voice recorder. $420, January 2027.'
function samples(count = 4): Reference[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 'ref-' + i,
    title: 'csms-0' + (50 + i),
    project,
    created: '2026-01-01',
    note: i === 0 ? 'Keep the bright colors.' : 'Use tight typography.',
    description: 'Small details',
    source: '',
    tags: [],
    colors: ['#000000'],
    width: 1450,
    height: 900,
    starred: false,
    method: 'local',
  }))
}
const ids = (rows: { id: string }[]) => rows.map((r) => r.id)

test('exact requests preserve order, scope and exclusions, including across a small page limit', () => {
  const refs = samples()
  refs.push({ ...refs[0], project: 'Other', id: 'outside' })
  const settings = initialSettings()
  const ordered = ['ref-2', 'ref-0', 'ref-3', 'ref-1']
  const only = makeBrief(refs, project, task, settings, undefined, true, {
    reference_ids: ordered,
    limit: 1,
  })
  assert.deepEqual(ids(only.matches), ordered)
  assert.deepEqual(only.project_candidates, [])
  assert.deepEqual(ids(makeBrief(refs, project, 'Use only csms-050').matches), ['ref-0'])
  assert.throws(() => makeBrief(refs, project, 'Use only csms-999'), /unavailable/)
  assert.throws(
    () =>
      makeBrief(refs, project, 'Use only csms-050', settings, undefined, true, {
        exclude_reference_ids: ['ref-0'],
      }),
    /also excluded/,
  )
  assert.throws(
    () =>
      makeBrief([refs[0], refs[0]], project, task, settings, undefined, true, {
        reference_ids: ['ref-0'],
      }),
    /Ambiguous reference ID/,
  )
  const prefer = makeBrief(refs, project, 'typography', settings, undefined, true, {
    reference_titles: ['CSMS-050'],
    reference_mode: 'prefer',
    exclude_reference_titles: ['csms-052'],
  })
  assert.deepEqual(ids(prefer.matches), ['ref-0', 'ref-1', 'ref-3'])
  assert.equal(prefer.candidate_count, 0)
  assert.throws(
    () => makeBrief(refs, project, task, settings, undefined, true, { reference_ids: ['outside'] }),
    /unavailable/,
  )
  settings.directions[0].picks = [{ id: 'outside', focus: ['Spacing'] }]
  assert.deepEqual(ids(makeBrief(refs, '', task, settings).matches), ['outside'])
  assert.throws(
    () => makeBrief(refs, project, 'Use only csms-050', settings),
    /Ambiguous.*ref-0.*outside/,
  )
  assert.deepEqual(
    ids(
      makeBrief(refs, project, task, settings, undefined, true, { reference_ids: ['outside'] })
        .matches,
    ),
    ['outside'],
  )
  assert.throws(
    () =>
      makeBrief(refs, project, task, settings, undefined, true, {
        reference_ids: ['ref-1'],
        exclude_reference_titles: ['csms-051'],
      }),
    /also excluded/,
  )
  assert.throws(
    () =>
      makeBrief(refs, project, task, settings, undefined, true, {
        reference_ids: ['ref-1', 'ref-1'],
      }),
    /duplicate/,
  )
})

test('negative terms never count as positive evidence and the project stays browsable', () => {
  const refs = samples()
  assert.deepEqual(
    ids(makeBrief(refs, project, 'Use bright colors for an AI voice recorder').matches),
    ['ref-0'],
  )
  const brief = makeBrief(refs, project, 'Avoid bright colors for an AI voice recorder')
  assert.deepEqual(brief.matches, [])
  assert.deepEqual(brief.exclusions, ['bright colors'])
  assert.equal(brief.project_candidates.length, 4)
  assert.equal(makeBrief(refs, '', task).project_candidates.length, 0)
  assert.equal(makeBrief([], project, task).candidate_count, 0)
})

test('paging keeps chosen items, covers different aspects and offers each remaining item once', () => {
  const refs = samples(14)
  refs[0].note = 'Color'
  refs[13].note = 'Layout'
  const page = (offset: number) =>
    makeBrief(refs, project, 'Typography and layout', undefined, undefined, true, {
      reference_ids: ['ref-0'],
      reference_mode: 'prefer',
      exclude_reference_ids: ['ref-5'],
      offset,
    })
  const first = page(0)
  assert.equal(first.matches[0].id, 'ref-0')
  assert.ok(first.matches.some((r) => r.note === 'Layout'))
  assert.equal(first.next_offset, 6)
  const second = page(first.next_offset)
  assert.deepEqual(ids(first.matches), ids(second.matches))
  assert.equal(second.next_offset, null)
  assert.equal(second.candidate_count, 10)
  assert.deepEqual(
    ids([...first.matches, ...first.project_candidates, ...second.project_candidates]).sort(),
    ids(refs)
      .filter((id) => id !== 'ref-5')
      .sort(),
  )
  assert.throws(() => page(10), /offset/)
})

test('a marked logo joins its own project’s automatic briefs without taking a match’s place', () => {
  const refs = samples(8)
  const poster = 'A typography poster'
  const plain = makeBrief(refs, project, poster)
  refs[7] = { ...refs[7], note: '', logo: true }
  const brief = makeBrief(refs, project, poster)
  assert.equal(plain.matches.length, 3)
  assert.deepEqual(ids(brief.matches), [...ids(plain.matches), 'ref-7'])
  assert.equal(brief.matches[3].reason, 'Brand logo · ' + project)
  assert.ok(!ids(brief.project_candidates).includes('ref-7'))
  assert.equal(brief.text.match(/Brand logo — /g)?.length, 1)
  assert.match(brief.text, /approved logo[^\n]*Do not use any other version you find/)
  // The mark beats a title that only looks like a logo.
  refs[1].title = 'Old logo'
  assert.doesNotMatch(makeBrief(refs, project, poster).text, /Possible logo/)
  // A logo still needs previews beside it when nothing else matches.
  assert.match(makeBrief(refs, project, 'Zebra').text, /No direct matches besides the logo/)

  const chosen = (selection: Parameters<typeof makeBrief>[6]) =>
    ids(makeBrief(refs, project, poster, undefined, undefined, true, selection).matches)
  assert.deepEqual(chosen({ reference_ids: ['ref-2'] }), ['ref-2'])
  assert.ok(!chosen({ exclude_reference_ids: ['ref-7'] }).includes('ref-7'))
  const preferred = chosen({ reference_ids: ['ref-7'], reference_mode: 'prefer' })
  assert.equal(preferred.filter((id) => id === 'ref-7').length, 1)

  // Another project can borrow the image through a direction, but it is not that brand's logo.
  const settings = initialSettings()
  settings.directions[0].picks = [{ id: 'ref-7', focus: [] }]
  const other = makeBrief(refs, 'Other', poster, settings)
  assert.deepEqual(ids(other.matches), ['ref-7'])
  assert.doesNotMatch(other.text, /(?:Brand|Possible) logo — /)
  // Pinning the logo in its own project does not list it twice or cost a match.
  assert.deepEqual(ids(makeBrief(refs, project, poster, settings).matches), ids(brief.matches))
})

test('a brief holds the newest three logos and stays within the selection limit', () => {
  const refs = samples(16).map((r, i) =>
    i < 4 ? { ...r, note: '', logo: true, created: '2026-01-0' + (i + 1) } : r,
  )
  assert.deepEqual(ids(makeBrief(refs, project, 'Zebra').matches), ['ref-3', 'ref-2', 'ref-1'])
  const full = makeBrief(refs, project, 'Zebra', undefined, undefined, true, {
    reference_ids: ids(refs.slice(4)),
    reference_mode: 'prefer',
  })
  assert.equal(full.matches.length, 12)
})

test('numbered product photos match a launch brief, and naming one picks just that photo', () => {
  const soma = 'Soma'
  const launch = 'An instagram post for a new product launch.'
  const photo = (id: string, title: string, extra: Partial<Reference> = {}): Reference => ({
    ...samples(1)[0],
    id,
    title,
    project: soma,
    note: '',
    description: '',
    ...extra,
  })
  const logo = photo('logo', 'Soma', { logo: true })
  const numbered = [1, 2, 3, 4].map((n) => photo('p' + n, 'product' + n))
  const brief = makeBrief([logo, ...numbered], soma, launch)
  assert.deepEqual(ids(brief.matches), ['p1', 'p2', 'p3', 'logo'])
  assert.deepEqual(ids(brief.project_candidates), ['p4'])
  assert.match(brief.text, /These are additional project examples/)
  assert.deepEqual(ids(makeBrief([logo, ...numbered], soma, 'A post using product2').matches), [
    'p2',
    'logo',
  ])
  // A space, dash or # before the number means the same photo, in the task and in the title.
  const picked = (task: string, refs = numbered) =>
    ids(makeBrief([logo, ...refs], soma, task).matches)
  for (const name of ['product 4', 'Product-4', 'product #4'])
    assert.deepEqual(picked('A post featuring ' + name + '.'), ['p4', 'logo'])
  assert.deepEqual(picked('A post with product 4 and product 2'), ['p2', 'p4', 'logo'])
  const spaced = [1, 2, 3, 4].map((n) => photo('p' + n, 'Product ' + n))
  assert.deepEqual(picked('A post featuring product 4', spaced), ['p4', 'logo'])
  assert.deepEqual(picked('A post featuring product4', spaced), ['p4', 'logo'])
  assert.deepEqual(picked(launch, spaced), ['p1', 'p2', 'p3', 'logo'])
  // Numbers that name no saved image leave the word as it was.
  for (const task of ['A post for product 9', 'Our product 4.5 stars', 'A product 4 x 5 post'])
    assert.deepEqual(picked(task), ['p1', 'p2', 'p3', 'logo'])
  // Short stems and numbers inside a word are not shortened.
  for (const [title, task] of [
    ['mp4', 'An mp poster'],
    ['pro2duct', 'A pro poster'],
  ])
    assert.deepEqual(ids(makeBrief([logo, photo('x', title)], soma, task).matches), ['logo'])
  // An avoided trait stays avoided when it is numbered.
  const avoided = photo('x', 'product1', {
    purpose: { focus: [], borrow: '', avoid: 'product', inspirationOnly: false },
  })
  assert.deepEqual(ids(makeBrief([logo, avoided], soma, launch).matches), ['logo'])
})

test('a brief where only the logo matched points the agent to product photos in the previews', () => {
  const refs = samples(4).map((r) => ({ ...r, note: '', description: '' }))
  const hint = /photos of the product\. If this is a launch or product post, use the ones/
  const launch = 'An instagram post for a new product launch.'
  assert.doesNotMatch(makeBrief(refs, project, launch).text, hint)
  refs[0] = { ...refs[0], logo: true }
  const brief = makeBrief(refs, project, launch)
  assert.deepEqual(ids(brief.matches), ['ref-0'])
  assert.match(brief.text, hint)
  assert.doesNotMatch(brief.text, /additional project examples/)
  const only = makeBrief(refs, project, launch, undefined, undefined, true, {
    reference_ids: ['ref-0'],
  })
  assert.doesNotMatch(only.text, hint)
  assert.doesNotMatch(makeBrief([refs[0]], project, launch).text, hint)
})

test('MCP preserves handoff, attachment numbering, full detail and attribution across previews', async (t) => {
  const refs = samples()
  const settings = initialSettings()
  const bytes = await sharp({
    create: { width: 1450, height: 900, channels: 3, background: 'red' },
  })
    .jpeg()
    .toBuffer()
  let reads = 0
  const store = {
    kind: 'local',
    list: async () => ({ projects: [project], references: refs }),
    settings: async () => settings,
    image: async (r: Reference) => {
      reads++
      if (r.id === 'ref-1') throw Error('Unavailable')
      return bytes
    },
  } as Store
  const server = createSloplessServer(store, 'http://127.0.0.1')
  const client = new Client({ name: 'selection', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  await server.connect(left)
  await client.connect(right)
  t.after(async () => {
    await client.close()
    await server.close()
  })
  const call = async (args: Record<string, unknown>, name = 'get_design_brief') =>
    CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
  const copied = (brief: ReturnType<typeof makeBrief>) => {
    const prompt = brief.prompt('local')
    return JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1))
  }
  refs[0].purpose = {
    focus: ['Color'],
    borrow: 'Orange accent',
    avoid: 'Red background',
    inspirationOnly: true,
  }
  const args = copied(makeBrief(refs, project, task, settings))
  assert.equal(args.expected_library, 'local')
  assert.equal(args.task, task)
  assert.equal(args.direction, undefined)
  const plain = await call({ ...args, include_images: false })
  assert.equal(reads, 0)
  assert.equal(plain.content.length, 1)
  const result = await call(args)
  assert.equal(reads, 4)
  assert.equal(result.content.length, 4)
  const data = result.structuredContent!
  assert.equal(data.library, 'local')
  assert.equal(data.brief_id, plain.structuredContent?.brief_id)
  assert.equal(data.direction_origin, 'Workspace default')
  assert.equal(data.medium, 'Instagram ad')
  assert.deepEqual(data.required_facts, ['$420', 'January 2027'])
  assert.deepEqual(data.matches, [])
  assert.equal(data.project_count, 4)
  assert.equal(data.candidate_count, 4)
  const entries = data.project_candidates as Record<string, unknown>[]
  assert.deepEqual(
    entries.map((r) => r.image_index),
    [1, null, 2, 3],
  )
  assert.equal(entries[1].image_status, 'missing')
  assert.deepEqual(entries[0].purpose, refs[0].purpose)
  assert.equal(entries[0].note, refs[0].note)
  assert.equal('logo' in entries[0], false)
  assert.equal(entries[0].observation, refs[0].description)
  assert.match(
    (result.content[0] as { text: string }).text,
    /ref-1 · image missing[\s\S]*ref-2 · image 2/,
  )
  const width = async (image: (typeof result.content)[number]) => {
    assert.equal(image.type, 'image')
    return (await sharp(Buffer.from(image.data, 'base64')).metadata()).width
  }
  assert.equal(await width(result.content[1]), 360)
  assert.equal(entries[0].print_size, undefined)
  const poster = await call({ project, task: 'Digital 18x24 poster for print', limit: 1 })
  const print = poster.structuredContent!
  const [row] = print.project_candidates as Record<string, unknown>[]
  assert.match(String(row.print_size), /1450 × 900 px.*about 50 ppi/)
  assert.ok(!('motion' in (print.guardrails as object)))
  assert.doesNotMatch(String(print.brief_text), /reduced-motion|keyboard|review:page/)
  const exact = copied(
    makeBrief(refs, project, task, settings, 'Master', false, { reference_titles: ['csms-050'] }),
  )
  const full = await call({ ...exact, image_detail: 'full' })
  assert.match(
    (full.content[0] as { text: string }).text,
    /Inspiration only[\s\S]*Borrow — Orange accent[\s\S]*Avoid — Red background/,
  )
  assert.equal(full.structuredContent?.direction_origin, 'One-time choice')
  assert.equal(await width(full.content[1]), 1450)
  assert.match((full.content[0] as { text: string }).text, /image 1 · 1450 × 900 px/)
  const several = await call({
    project,
    task,
    reference_ids: ['ref-3', 'ref-0', 'ref-2'],
    image_detail: 'full',
  })
  assert.deepEqual(await Promise.all(several.content.slice(1).map(width)), [1450, 1450, 1450])
  for (const extra of [
    { reference_ids: ids(refs) },
    { reference_ids: ['ref-0'], reference_mode: 'prefer' },
    {},
  ])
    assert.ok((await call({ project, task, ...extra, image_detail: 'full' })).isError)
  assert.ok(!JSON.stringify(full.structuredContent?.matches).includes('observation'))
  const report = {
    ...args,
    brief_id: data.brief_id,
    used: refs.map((r) => ({ id: r.id, influence: 'Used the alignment described in the note.' })),
  }
  assert.deepEqual((await call(report, 'report_reference_usage')).structuredContent?.unused, [])
  const invalid = await call({ project, task, reference_ids: ['ghost'] })
  assert.equal(invalid.isError, true)
  assert.equal(invalid.content.length, 1)
  refs[3].logo = true
  const marked = await call({ project, task, include_images: false })
  assert.deepEqual(
    (marked.structuredContent!.matches as Record<string, unknown>[]).map((r) => [r.id, r.logo]),
    [['ref-3', true]],
  )
  // The logo arrives at its stored size beside small previews. A logo sheet does not.
  const branded = await call({ project, task })
  assert.deepEqual(await Promise.all(branded.content.slice(1).map(width)), [1450, 360, 360])
  refs[3].title = 'Logo sheet'
  assert.equal(await width((await call({ project, task })).content[1]), 880)
  refs[3].title = 'csms-053'
  delete refs[3].logo
  // A comparison is scoped to the current brief, including the image's purpose.
  const compareRender = async (referenceId: string, id: string, briefId?: unknown) => {
    const selection = { project, reference_ids: [referenceId] }
    const brief = await call({ ...selection, task, include_images: false })
    const compare = { ...selection, id, brief_id: briefId ?? brief.structuredContent?.brief_id }
    return call(
      {
        task,
        revision: 'preview',
        evidence: [],
        captures: [{ width: 1440, screenshot: bytes.toString('base64') }],
        compare,
      },
      'review_design',
    )
  }
  const before = reads
  assert.ok((await compareRender('ref-0', 'ref-0')).isError) // inspiration only
  assert.ok((await compareRender('ref-2', 'ref-1')).isError) // outside this selection
  assert.ok((await compareRender('ref-2', 'ref-2', '0'.repeat(64))).isError)
  assert.equal(reads, before)
  refs[2].purpose = { focus: ['Color'], borrow: '', avoid: '', inspirationOnly: false }
  const compared = await compareRender('ref-2', 'ref-2')
  assert.ok(!compared.isError)
  const audit = compared.structuredContent?.audit as {
    screens: { reference: Record<string, unknown> }[]
  }
  assert.equal(audit.screens[0].reference.id, 'ref-2')
  assert.equal(audit.screens[0].reference.palette_overlap_percent, 100)
  assert.deepEqual(audit.screens[0].reference.tone_delta_points, { light: 0, dark: 0 })
  assert.ok(!('edge_share' in audit.screens[0].reference))
  assert.equal(reads, before + 1)
  delete refs[2].purpose
  assert.ok((await compareRender('ref-1', 'ref-1')).isError) // unavailable image
  refs[2].note = 'A new note'
  assert.equal((await call(report, 'report_reference_usage')).isError, true)
  settings.assignments.push({ project, directionId: 'master' })
  assert.equal((await call(args)).isError, true)
  assert.ok(!(await call(exact)).isError)
  settings.assignments = []
  refs.pop()
  assert.equal((await call(args)).isError, true)
})

test('purpose is separate from observations and avoided traits cannot promote a reference', () => {
  const refs = samples(2)
  refs[0].purpose = {
    focus: ['Layout'],
    borrow: 'Asymmetric grid',
    avoid: 'Neon',
    inspirationOnly: false,
  }
  refs[0].description = 'neon'
  refs[0].tags = ['neon']
  const brief = makeBrief(refs, project, 'Asymmetric layout', undefined, undefined, false)
  assert.deepEqual(ids(brief.matches), ['ref-0'])
  assert.match(brief.text, /Focus — Layout/)
  assert.deepEqual(makeBrief(refs, project, 'Neon').matches, [])
  assert.match(makeBrief(refs, project, 'Neon').text, /Avoid — Neon/)
})

test('copied briefs and reports reject the wrong library before any project lookup', async (t) => {
  const refs = samples()
  const brief = makeBrief(refs, project, task)
  const clients = new Map<string, Client>()
  let lookups = 0
  for (const kind of ['local', 'hosted'] as const) {
    const store = {
      kind,
      list: async () => {
        lookups++
        return { projects: [project], references: refs }
      },
      settings: async () => null,
    } as Store
    const server = createSloplessServer(store, 'https://example.test')
    const client = new Client({ name: kind, version: '1' })
    const [left, right] = InMemoryTransport.createLinkedPair()
    await server.connect(left)
    await client.connect(right)
    clients.set(kind, client)
    t.after(async () => {
      await client.close()
      await server.close()
    })
  }

  for (const target of ['hosted', 'local'] as const) {
    const prompt = brief.prompt(target)
    const args = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1))
    assert.equal(args.expected_library, target)
    if (target === 'hosted') {
      // Agents save the server under different names, so the usual one is a hint, not a requirement.
      for (const mode of ['build', 'test'] as const) {
        const copied = brief.prompt('hosted', mode)
        assert.match(
          copied,
          /usually named slopless_cloud but may be saved as slopless or another name/,
        )
        assert.doesNotMatch(copied, /only the slopless_cloud/)
      }
    }
    assert.deepEqual(args.expected_selection, brief.expected_selection)
    const correct = clients.get(target)!
    const wrong = clients.get(target === 'local' ? 'hosted' : 'local')!
    const result = CallToolResultSchema.parse(
      await correct.callTool({
        name: 'get_design_brief',
        arguments: { ...args, include_images: false },
      }),
    )
    assert.equal(result.structuredContent?.library, target)
    const report = { ...args, brief_id: result.structuredContent?.brief_id, used: [] }
    assert.ok(
      !(await correct.callTool({ name: 'report_reference_usage', arguments: report })).isError,
    )
    const before = lookups
    for (const [name, input] of [
      ['get_design_brief', args],
      ['report_reference_usage', report],
    ] as const) {
      const rejected = await wrong.callTool({ name, arguments: input })
      assert.equal(rejected.isError, true)
      assert.match(
        JSON.stringify(rejected.content),
        target === 'hosted' ? /slopless_cloud/ : /slopless_http/,
      )
    }
    assert.equal(lookups, before)
  }
})

test('direction picks from other projects stay out of a brief unless they are chosen', () => {
  const refs = samples()
  refs.push({ ...refs[0], id: 'borrowed', title: 'Dials', project: 'Other', starred: true })
  const settings = initialSettings()
  settings.directions[0].picks = [{ id: 'borrowed', focus: ['Typography'] }]
  const brief = (name: string, options = {}) =>
    makeBrief(refs, name, 'Typography and small details', settings, undefined, true, options)
  const automatic = brief(project)
  assert.ok(automatic.matches.length)
  assert.doesNotMatch(automatic.text, /Dials/)
  assert.ok(!ids(automatic.project_candidates).includes('borrowed'))
  // Excluding everything the project has does not bring them back.
  const skipped = brief(project, { exclude_reference_ids: refs.slice(0, 4).map((r) => r.id) })
  assert.deepEqual(skipped.matches, [])
  const chosen = brief(project, { reference_ids: ['borrowed'], reference_mode: 'prefer' })
  assert.equal(chosen.matches[0].id, 'borrowed')
  assert.ok(chosen.matches.length > 1)
  // A project without references, or no project, still starts from the direction.
  assert.deepEqual(ids(brief('Empty').matches), ['borrowed'])
  assert.deepEqual(ids(brief('').matches), ['borrowed'])
  // A pick saved in this project still leads.
  assert.equal(brief('Other').matches[0].id, 'borrowed')
})

test('the images in a brief stay under the hosted response limit, however detailed they are', async () => {
  const noise = await sharp({
    create: {
      width: 2400,
      height: 2400,
      channels: 3,
      background: '#888',
      noise: { type: 'gaussian', mean: 128, sigma: 60 },
    },
  })
    .jpeg({ quality: 91 })
    .toBuffer()
  const refs = samples(18).map((r, i) => (i < 3 ? { ...r, note: '', logo: true } : r))
  const store = {
    kind: 'local',
    list: async () => ({ projects: [project], references: refs }),
    settings: async () => initialSettings(),
    image: async () => noise,
  } as unknown as Store
  const server = createSloplessServer(store, 'http://127.0.0.1')
  const client = new Client({ name: 'selection', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  await server.connect(left)
  await client.connect(right)
  try {
    for (const args of [
      { reference_ids: ids(refs.slice(3, 6)), image_detail: 'full' },
      { reference_ids: ids(refs.slice(3, 12)), reference_mode: 'prefer' },
    ]) {
      const result = CallToolResultSchema.parse(
        await client.callTool({ name: 'get_design_brief', arguments: { project, task, ...args } }),
      )
      assert.equal(result.content.length, args.image_detail ? 4 : 19)
      assert.ok(JSON.stringify(result).length < 4_500_000)
    }
  } finally {
    await client.close()
    await server.close()
  }
})
