import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { degrees, PDFDocument, rgb } from 'pdf-lib'
import sharp from 'sharp'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import {
  issueFileCheck,
  markedLogos,
  openCapture,
  readFileCheck,
  sealCapture,
} from '../src/lib/file-check-pass'
import { inspectFile } from '../src/lib/file-checks'
import { issuePass, readPass } from '../src/lib/finished'
import { localStore } from '../src/lib/local'
import type { Reference } from '../src/lib/model'
import { readPixels } from '../src/lib/pixels'
import { reviewPlan } from '../src/mcp/review'
import { createSloplessServer } from '../src/mcp/server'

const poster = 'Printable letter poster for a cola launch'
const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: 'crimson' } })
    .png()
    .toBuffer()
type Page = Awaited<ReturnType<typeof newPage>>
async function newPage(width = 612, height = 792) {
  const doc = await PDFDocument.create()
  return { doc, page: doc.addPage([width, height]) }
}
const save = async ({ doc }: Page) => Buffer.from(await doc.save())
const find = (result: Awaited<ReturnType<typeof inspectFile>>, id: string) =>
  result.checks.find((c) => c.id === id)

test('art that reaches the edge needs bleed, and real bleed is measured', async () => {
  const red = { color: rgb(0.9, 0, 0) }
  const flat = await newPage()
  flat.page.drawRectangle({ x: 0, y: 200, width: 612, height: 200, ...red })
  const none = find(await inspectFile(await save(flat), poster, []), 'bleed')
  assert.equal(none?.status, 'issue')
  assert.match(none!.detail, /left and right edges, but the PDF has no bleed/)

  const inset = await newPage()
  inset.page.drawRectangle({ x: 40, y: 200, width: 500, height: 200, ...red })
  assert.equal(find(await inspectFile(await save(inset), poster, []), 'bleed')?.status, 'ok')

  // Nine points on each side is an eighth of an inch.
  const print = await newPage(630, 810)
  print.page.setTrimBox(9, 9, 612, 792)
  print.page.setBleedBox(0, 0, 630, 810)
  print.page.drawRectangle({ x: 0, y: 0, width: 630, height: 810, ...red })
  const ready = await inspectFile(await save(print), poster, [])
  assert.equal(ready.size, '8.5 × 11 in')
  assert.match(find(ready, 'bleed')!.detail, /left, right, top and bottom edges.*0\.13 in of bleed/)
  assert.equal(find(ready, 'bleed')!.status, 'ok')
  print.page.setBleedBox(6, 6, 618, 798)
  assert.match(
    find(await inspectFile(await save(print), poster, []), 'bleed')!.detail,
    /only 0\.04 in/,
  )
})

test('a page made larger for bleed counts, even when the PDF does not mark it', async () => {
  const letter = 'US letter poster for print'
  const page = await newPage(630, 810)
  page.page.drawRectangle({ x: 0, y: 0, width: 630, height: 810, color: rgb(0.9, 0, 0) })
  const file = await save(page)
  const sized = await inspectFile(file, letter, [])
  assert.equal(sized.size, '8.5 × 11 in')
  assert.equal(find(sized, 'bleed')?.status, 'ok')
  assert.match(find(sized, 'bleed')!.detail, /0\.13 in of bleed/)
  // Without a size in the task there is no way to tell, so it says what to add.
  assert.match(find(await inspectFile(file, poster, []), 'bleed')!.detail, /add the final size/)
  // A sheet that is simply another size is not mistaken for bleed.
  const wide = await newPage(630, 1000)
  wide.page.drawRectangle({ x: 0, y: 0, width: 630, height: 1000, color: rgb(0.9, 0, 0) })
  const other = await inspectFile(await save(wide), letter, [])
  assert.equal(find(other, 'bleed')?.status, 'issue')
  assert.match(other.size, /^8\.75 × 13\.89/)
})

test('placed images are measured at their printed size, inside groups and when turned', async () => {
  const sheet = await newPage()
  const image = await sheet.doc.embedPng(await png(300, 150))
  sheet.page.drawImage(image, { x: 40, y: 40, width: 72, height: 36, rotate: degrees(30) })
  const sharpEnough = find(await inspectFile(await save(sheet), poster, []), 'sharpness')
  assert.equal(sharpEnough?.status, 'ok')
  assert.match(sharpEnough!.detail, /300 ppi/)

  // The page becomes a group on another, at four times the size.
  const outer = await newPage()
  const [copy] = await outer.doc.embedPdf(await save(sheet))
  outer.page.drawPage(copy, { x: 0, y: 0, xScale: 4, yScale: 4 })
  const soft = find(await inspectFile(await save(outer), poster, []), 'sharpness')
  assert.equal(soft?.status, 'issue')
  assert.match(soft!.detail, /300 × 150 px printed 4 × 2 in \(75 ppi\)/)
})

test('a small marked logo is named with its printed size and a bigger file to use', async () => {
  const sheet = await newPage()
  const image = await sheet.doc.embedPng(await png(190, 63))
  sheet.page.drawImage(image, { x: 40, y: 40, width: 45.6, height: 15.1 })
  const logos = [{ width: 190, height: 63, twins: [{ width: 2400, height: 796 }] }]
  const small = find(await inspectFile(await save(sheet), poster, logos), 'logo')
  assert.equal(small?.status, 'issue')
  assert.match(small!.detail, /0\.63 in wide, 7% of the page.*only 190 × 63 px.*2400 px file/)
  // The brief and the file check use one limit, so a logo that passes there passes here.
  const enough = [{ width: 560, height: 180, twins: [] }]
  assert.equal(
    find(await inspectFile(await save(sheet), poster, enough), 'logo')?.status,
    'unknown',
  )
  // An SVG original stays sharp, whatever size its preview is.
  const vector = [{ width: 200, height: 66, twins: [], vector: true as const }]
  assert.equal(
    find(await inspectFile(await save(sheet), poster, vector), 'logo')?.status,
    'unknown',
  )
  const absent = [{ width: 1800, height: 600, twins: [] }]
  const missing = find(await inspectFile(await save(sheet), poster, absent), 'logo')
  assert.equal(missing?.status, 'unknown')
  // The bigger file is marked, and the piece still uses the small one.
  const swapped = [{ width: 4000, height: 1327, twins: [{ width: 190, height: 63 }] }]
  const wrong = find(await inspectFile(await save(sheet), poster, swapped), 'logo')
  assert.equal(wrong?.status, 'issue')
  assert.match(wrong!.detail, /190 × 63 px file with the logo’s name, not the logo marked/)
})

test('images say what they cannot show, and other files are refused', async () => {
  const flat = await inspectFile(await png(400, 500), 'Poster for print, 11 x 17 in', [])
  assert.equal(flat.size, '400 × 500 px')
  assert.equal(find(flat, 'bleed')?.status, 'unknown')
  assert.equal(find(flat, 'sharpness')?.status, 'issue')
  assert.deepEqual((await inspectFile(await png(1080, 1350), 'Instagram post', [])).checks, [])
  await assert.rejects(
    inspectFile(Buffer.from('%PDF-1.7 broken'), poster, []),
    /could not be opened/,
  )
  await assert.rejects(inspectFile(Buffer.from('<svg/>'), poster, []), /valid PDF, PNG/)
})

test('only logos the designer marked in this project count', () => {
  const ref = (id: string, extra: Partial<Reference>) =>
    ({
      id,
      title: 'Cola logo',
      project: 'Cola',
      note: '',
      tags: [],
      width: 190,
      height: 63,
      ...extra,
    }) as Reference
  const refs = [
    ref('a', { logo: true }),
    ref('b', { width: 2400 }),
    ref('c', { logo: true, project: 'Other' }),
    ref('d', { title: 'Can', width: 3000 }),
  ]
  assert.deepEqual(markedLogos(refs, 'Cola'), [
    { width: 190, height: 63, twins: [{ width: 2400, height: 63 }] },
  ])
})

test('an agent has a file measured with a pass that opens nothing else', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slopless-check-'))
  process.env.SLOPLESS_DATA_DIR = dir
  t.after(() => {
    delete process.env.SLOPLESS_DATA_DIR
    rmSync(dir, { recursive: true, force: true })
  })
  const { POST } = await import('../src/app/api/check/route')
  const server = createSloplessServer(localStore(), 'http://127.0.0.1:3000')
  const client = new Client({ name: 'check-test', version: '1' })
  const [left, right] = InMemoryTransport.createLinkedPair()
  t.after(() => Promise.all([client.close(), server.close()]))
  await server.connect(left)
  await client.connect(right)
  const ask = async (args: object) =>
    CallToolResultSchema.parse(
      await client.callTool({ name: 'check_finished_file', arguments: { task: poster, ...args } }),
    )
  assert.ok((await ask({ project: 'Missing' })).isError)
  const { structuredContent } = await ask({ project: 'studio site' })
  const pass = (structuredContent as { headers: Record<string, string> }).headers['X-Upload-Pass']
  const send = (token: string, body: Buffer, headers = {}) =>
    POST(
      new Request('http://127.0.0.1:3000/api/check', {
        method: 'POST',
        headers: { host: '127.0.0.1:3000', 'x-upload-pass': token, ...headers },
        body: new Uint8Array(body),
      }),
    )
  const response = await send(pass, await save(await newPage()))
  assert.equal(response.status, 200)
  const measured = await response.json()
  assert.deepEqual([measured.level, measured.format], ['measured', 'pdf'])

  // A screenshot too large to paste reaches review_design as a short code instead.
  const review = async (args: object) =>
    CallToolResultSchema.parse(
      await client.callTool({
        name: 'review_design',
        arguments: {
          task: poster,
          revision: 'one',
          evidence: reviewPlan(poster).map(({ id }) => ({
            id,
            status: 'pass',
            observation: 'Looked at ' + id,
          })),
          ...args,
        },
      }),
    )
  const shot = await png(2880, 1800)
  const { review_capture } = await (await send(pass, shot)).json()
  assert.equal(review_capture.width, 2880)
  assert.ok(review_capture.capture_code.length < 300)
  const seen = await review({ captures: [review_capture], strictness: 'strict' })
  const inline = await review({
    captures: [{ width: 2880, screenshot: shot.toString('base64') }],
    strictness: 'strict',
  })
  assert.ok(!seen.isError)
  assert.deepEqual(seen.structuredContent, inline.structuredContent)
  assert.match(String(seen.structuredContent!.level), /partly measured/)
  // A print PDF works too, with its colors the right way round.
  const { capture_code } = measured.review_capture
  assert.equal(measured.review_capture.width, 816)
  assert.ok(!(await review({ captures: [{ width: 816, capture_code }] })).isError)
  const red = await newPage()
  red.page.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(0.9, 0, 0) })
  const { render } = await inspectFile(await save(red), poster, [])
  assert.deepEqual(render?.pixels.color.dominant, [{ swatch: '#f01010', percent: 100 }])
  const broken = await review({ captures: [{ width: 816, capture_code: capture_code + 'x' }] })
  assert.ok(broken.isError)
  assert.match(JSON.stringify(broken.content), /Copy it exactly/)

  // Observations alone are enough, whatever options come with them.
  const words = await review({
    captures: [],
    strictness: 'balanced',
    intentional: [{ rule: 'type', reason: 'The designer chose it.' }],
  })
  assert.ok(!words.isError)
  assert.equal(words.structuredContent!.status, 'checked')
  assert.match(String(words.structuredContent!.captures), /none needed.*strictness and intentional/)

  assert.equal((await send(pass, Buffer.alloc(4_500_000))).status, 413)
  assert.equal((await send(pass, Buffer.alloc(0))).status, 413)
  assert.equal((await send(pass + 'x', await png(9, 9))).status, 403)
  assert.equal((await send(pass, await png(9, 9), { origin: 'https://example.org' })).status, 403)

  // A pass for one upload never works for the other.
  const piece = issuePass('owner', { task: poster, project: '', note: '' }, 'secret')
  const check = issueFileCheck({ task: poster, logos: [] }, 'secret')
  assert.throws(() => readFileCheck(piece, 'secret'), /not valid/)
  assert.throws(() => readPass(check, 'secret'), /not valid/)
  const code = sealCapture(await readPixels(await png(60, 60)), 'secret')
  assert.throws(() => readFileCheck(code, 'secret'), /not valid/)
  assert.throws(() => openCapture(check, 'secret'), /not valid/)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 16 * 60_000 })
  assert.throws(() => readFileCheck(check, 'secret'), /expired/)
  assert.equal(openCapture(code, 'secret').blank, true)
  t.mock.timers.tick(45 * 60_000)
  assert.throws(() => openCapture(code, 'secret'), /expired/)
})
