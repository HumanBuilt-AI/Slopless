import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import sharp from 'sharp'
import { PDFDocument } from 'pdf-lib'
import { makeBrief } from '../src/lib/brief'
import { initialSettings } from '../src/lib/directions'
import { type Reference } from '../src/lib/model'
import { issues, handoff } from '../src/lib/portable'
import { briefZip } from '../src/lib/brief-files'
import { originalFormat } from '../src/lib/original'
import { portableSchema } from '../src/lib/portable'

const project = 'Studio'
function ref(id: string, changes: Partial<Reference> = {}): Reference {
  return {
    id,
    title: id,
    project,
    note: '',
    description: '',
    colors: [],
    source: '',
    tags: [],
    starred: false,
    method: 'local',
    created: '2026',
    width: 50,
    height: 50,
    ...changes,
  }
}
const task = 'Instagram post “30% After Christmas Sale. Runs until January, 1st 2027”'
const settings = initialSettings()
settings.directions[0].prefer = 'Oversized type'
settings.assignments = [
  { project, guidelines: 'Restrained typography #F4F1EC\n[social] 96px margins\n[web] Navigation' },
]
const logo = ref('Official', { logo: true, logoVariant: 'Primary', original: 'png' })
const photo = ref('Christmas', {
  original: 'jpg',
  source: 'https://example.test/signed?token=secret',
  purpose: { inspirationOnly: true, focus: ['Layout'], avoid: 'Grain', borrow: 'Soft light' },
})
test('automatic handoff uses only matches, task-specific rules, role and provenance', () => {
  const brief = makeBrief(
    [ref('Unrelated'), photo, logo, ref('Other', { project: 'Elsewhere', logo: true })],
    project,
    task,
    settings,
  )
  const p = brief.portable
  assert.equal(brief.project_candidates.length, 1)
  assert.equal(portableSchema.parse(p).assets.length, 2)
  assert.deepEqual(
    p.assets.map((a) => a.role),
    ['Inspiration only', 'Official logo'],
  )
  assert.match(p.text, /96px margins/)
  assert.ok(p.text.includes(task))
  assert.ok(brief.text.includes(p.guidelines))
  assert.ok(p.text.indexOf('Restrained') < p.text.indexOf('Oversized'))
  assert.match(handoff(p), /conflicting guidance/)
  assert.doesNotMatch(JSON.stringify(p), /secret|Unrelated|Navigation|Elsewhere|previews below/)
  assert.match(p.text, /Soft light/)
  assert.match(p.text, /Grain/)
  assert.doesNotMatch(makeBrief([], 'Elsewhere', task, settings).portable.text, /Restrained/)
})
test('exact order, variants, no match, exclusions, logo sheets and legacy files', () => {
  const dark = ref('Another', { logo: true, logoVariant: 'Dark' })
  const refs = [dark, photo, logo]
  assert.deepEqual(
    makeBrief(refs, project, 'dark logo').matches.map((r) => r.id),
    [dark.id],
  )
  assert.deepEqual(makeBrief(refs, project, 'no logo').matches, [])
  const exact = makeBrief(refs, project, task, settings, undefined, true, {
    reference_ids: [dark.id, photo.id],
  }).portable
  assert.deepEqual(
    exact.assets.map((a) => a.id),
    [dark.id, photo.id],
  )
  assert.match(handoff(exact), /Attach the original/)
  assert.match(handoff(exact, [photo.id]), /Christmas is unavailable/)
  assert.match(
    handoff(makeBrief([ref('logo sheet', { logo: true })], project, task).portable),
    /standalone file/,
  )
  assert.match(handoff(makeBrief([photo], project, 'Zebra').portable), /No matches/)
  assert.match(handoff(makeBrief([photo], project, task).portable), /No official logo/)
  assert.match(
    handoff(makeBrief([dark, { ...dark, id: '2' }], project, task).portable),
    /Multiple official/,
  )
})
test('a project never silently exports private direction picks from another project', () => {
  const s = initialSettings()
  s.directions[0].picks = [{ id: 'other', focus: [] }]
  const refs = [ref('other', { project: 'Private', note: 'Private plan' })]
  const b = makeBrief(refs, project, task, s)
  assert.equal(b.matches.length, 1)
  assert.deepEqual(b.portable.assets, [])
  assert.doesNotMatch(b.portable.text, /Private plan/)
  assert.equal(
    makeBrief(refs, project, task, s, undefined, true, { reference_ids: ['other'] }).portable.assets
      .length,
    1,
  )
})
test('ZIP preserves transparent originals, filenames, missing IDs and PDF pages', async () => {
  const png = await sharp({
    create: { width: 3000, height: 600, background: '#ff000080', channels: 4 },
  })
    .png()
    .toBuffer()
  const preview = await sharp(png).flatten().jpeg().toBuffer()
  const p = makeBrief([photo, { ...logo, title: '../My/Mark' }], project, task, settings).portable
  const zip = unzipSync(await briefZip(p, new Map([[logo.id, { preview, file: png }]])))
  const manifest = JSON.parse(strFromU8(zip['manifest.json']))
  assert.equal(manifest.assets[0].file, null)
  assert.equal(manifest.assets[1].status, 'original')
  assert.ok(!Object.keys(zip).some((k) => k.includes('..')))
  assert.deepEqual(Buffer.from(zip[manifest.assets[1].file]), png)
  assert.match(strFromU8(zip['Brief.txt']), /Christmas is unavailable/)
  assert.equal(strFromU8(zip['Brand/Guidelines.txt']), p.guidelines)
  assert.ok((await PDFDocument.load(zip['Brief.pdf'])).getPageCount() >= 2)
  assert.ok(issues(p).length)
})
test('only static SVGs under the limit can travel as originals', async () => {
  const svg = (body: string) =>
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">' + body + '</svg>',
    )
  assert.equal(await originalFormat(svg('<path d="M0 0 L50 50" stroke="#123456"/>')), 'svg')
  for (const v of [
    '<script/>',
    '<image href="file:///test"/>',
    '<g onload="test"/>',
    '<path fill="url(https://example.com)"/>',
    '<foreignObject/>',
  ])
    await assert.rejects(originalFormat(svg(v)))
  await assert.rejects(originalFormat(Buffer.alloc(4194305)))
})
