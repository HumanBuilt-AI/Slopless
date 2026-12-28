import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import sharp from 'sharp'
import { makeBrief } from '../src/lib/brief'
import { initialSettings } from '../src/lib/directions'
import { briefZip, briefPDF, type Files } from '../src/lib/brief-files'
import { originalFormat } from '../src/lib/original'
import { portableSchema } from '../src/lib/portable'
import { editorial } from '../src/lib/publication'
import type { Reference } from '../src/lib/model'
const load = async (name: string) => readFileSync('public/brief-fonts/' + name + '.ttf')
const project = 'Paper Studio'
function reference(i: number): Reference {
  return {
    id: 'image-' + i,
    title: 'Image ' + i,
    note: '',
    project,
    description: '',
    method: 'local',
    created: '2026',
    width: 240,
    height: 240,
    source: '',
    colors: [],
    starred: false,
    tags: [],
    original: 'svg',
    file: 'sample.svg',
  }
}
const svg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><circle cx="120" cy="120" r="100" fill="#1d42ce"/></svg>',
)
const task = 'Instagram feed post 1080 × 1350 px, PNG. Exact copy “One line. January, 1st 2027”'
function fixture(count: number) {
  const refs = Array.from({ length: count }, (_, i) => reference(i))
  return { refs, selection: { reference_ids: refs.map((r) => r.id) } }
}
test('PDF and ZIP preserve selectable copy, SVG bytes, unique names, order and fixed page geometry', async () => {
  const { refs, selection } = fixture(4)
  refs[3].logo = true
  const settings = initialSettings()
  settings.assignments = [
    {
      project,
      guidelines:
        'Color: Bright #FF00FF\nTypeface: Inter | Headline\nFinal check: Read at phone size.',
    },
  ]
  const p = makeBrief(refs, project, task, settings, undefined, false, selection).portable
  const saved = portableSchema.parse(p)
  assert.equal(
    editorial(saved.publication!, saved.guidelines).copy[0],
    'One line. January, 1st 2027',
  )
  const preview = await sharp(svg).png().toBuffer()
  const files: Files = new Map(refs.map((a) => [a.id, { file: svg, preview }]))
  const zip = unzipSync(await briefZip({ ...saved, text: p.text }, files, load))
  assert.match(strFromU8(zip['Brief.md']), /One line\. January, 1st 2027/)
  const manifest = JSON.parse(strFromU8(zip['manifest.json']))
  const doc = await PDFDocument.load(zip['Brief.pdf'])
  assert.equal(doc.getPageCount(), 3)
  for (const page of doc.getPages()) {
    assert.deepEqual(page.getSize(), { width: 680, height: 880 })
    const stream = page.node.lookup(PDFName.of('Contents'), PDFArray).lookup(0, PDFRawStream)
    const ops = Buffer.from(decodePDFRawStream(stream).decode()).toString()
    assert.match(ops, /0\.078431\d+ 0\.066666\d+ 0\.058823\d+ rg/)
    assert.match(ops, / Tf/)
    assert.match(ops, / Tj/)
  }
  const names = doc.catalog
    .lookup(PDFName.of('Names'), PDFDict)
    .lookup(PDFName.of('EmbeddedFiles'), PDFDict)
    .lookup(PDFName.of('Names'), PDFArray)
  assert.equal(names.size(), 8)
  const seen = new Set()
  for (let i = 0; i < 4; i++) {
    const file = names.lookup(i * 2 + 1, PDFDict)
    const stream = file.lookup(PDFName.of('EF'), PDFDict).lookup(PDFName.of('F')) as PDFRawStream
    const a = manifest.assets[i]
    seen.add(a.attachment)
    assert.equal(a.priority, i + 1)
    assert.equal(a.id, refs[i].id)
    assert.deepEqual(Buffer.from(decodePDFRawStream(stream).decode()), svg)
    assert.deepEqual(Buffer.from(zip[a.file]), svg)
  }
  assert.equal(seen.size, 4)
})
test('long copy, long notes, twelve files, missing fonts, and unavailable required files paginate', async () => {
  const { refs, selection } = fixture(12)
  refs[0].note = 'Detail: 50%, 50%, 2x\n' + 'Look closely. '.repeat(65)
  refs[11].required = true
  const settings = initialSettings()
  settings.assignments = [
    {
      project,
      guidelines:
        'Typeface: Unavailable | Notes\n' + 'Check the official project artwork. '.repeat(140),
    },
  ]
  const text = 'Instagram post “' + 'Long copy. '.repeat(124) + 'End.”'
  const p = makeBrief(refs, project, text, settings, undefined, false, selection).portable
  const preview = await sharp(svg).png().toBuffer()
  const files: Files = new Map(refs.slice(0, -1).map((a) => [a.id, { file: svg, preview }]))
  const zip = unzipSync(
    await briefZip(p, files, async () => {
      throw Error('offline')
    }),
  )
  const doc = await PDFDocument.load(zip['Brief.pdf'])
  assert.ok(doc.getPageCount() > 7)
  const manifest = JSON.parse(strFromU8(zip['manifest.json']))
  assert.match(manifest.warnings.join(' '), /Font unavailable/)
  assert.equal(manifest.assets[11].status, 'missing')
  assert.equal(manifest.assets[11].separatelyRequired, true)
  assert.ok(strFromU8(zip['Brief.md']).includes(text))
})
test('zero matches do not export previews or private signed links, broken PNG fails full decode', async () => {
  const { refs } = fixture(1)
  refs[0].source = 'https://private.invalid/key?token=private'
  const p = makeBrief(refs, project, 'Zebra').portable
  assert.equal(p.assets.length, 0)
  assert.doesNotMatch(JSON.stringify(p), /private.invalid/)
  assert.equal((await PDFDocument.load(await briefPDF(p, new Map(), load))).getPageCount(), 2)
  const png = await sharp(svg).png().toBuffer()
  await assert.rejects(originalFormat(png.subarray(0, png.length / 2)))
})

test('project documents, notes and inventory never export private links, paths or data URLs', () => {
  const { refs, selection } = fixture(1)
  refs[0].note = 'Use the left edge. https://example.invalid/signed.png?token=private'
  refs[0].file = '/private/storage/source.svg'
  refs[0].source = 'https://example.invalid/?sig=private'
  const settings = initialSettings()
  settings.assignments = [
    { project, guidelines: 'Reference data:image/png;base64,AAAABBCC\nKeep the margin.' },
  ]
  const p = makeBrief(refs, project, task, settings, undefined, false, selection).portable
  assert.doesNotMatch(JSON.stringify(p), /token=|sig=|private\/storage|base64/)
  assert.match(p.text, /Keep the margin/)
  assert.match(p.text, /source.svg/)
  assert.ok(p.warnings.some((w) => w.includes('Private values')))
})

test('only confirmed paper logo crops blend with the light backing', async () => {
  const { refs, selection } = fixture(1)
  Object.assign(refs[0], { logo: true, tags: ['crop'], original: 'png', file: 'mark.png' })
  const p = makeBrief(refs, project, task, initialSettings(), undefined, false, selection).portable
  const file = await sharp(svg).flatten({ background: '#fff' }).png().toBuffer()
  for (const paperCrop of [false, true]) {
    const files: Files = new Map([[refs[0].id, { file, paperCrop }]])
    const doc = await PDFDocument.load(await briefPDF(p, files, load))
    const states = doc.getPage(1).node.Resources()!.lookup(PDFName.of('ExtGState'), PDFDict)
    const blended = states
      .keys()
      .some((key) => states.lookup(key, PDFDict).get(PDFName.of('BM')) === PDFName.of('Darken'))
    assert.equal(blended, paperCrop)
  }
})
