import sharp from 'sharp'
import { printMedium, printSize } from './brief'
import type { LogoFile } from './file-check-pass'
import { Problem } from './model'
import { measurePixels, type Pixels } from './pixels'
import { logoFit, sheetSize } from './sizes'

// Measured from the finished file itself, never from what an agent says about it.
export type FileCheck = {
  id: 'bleed' | 'sharpness' | 'logo' | 'pages'
  status: 'issue' | 'ok' | 'unknown'
  detail: string
}
type Placed = {
  width: number
  height: number
  printed: [number, number]
  ppi: number
}
export type Inspected = {
  format: string
  size: string
  checks: FileCheck[]
  // Tone and palette for review_design, with a width in screen pixels. Missing when the file is
  // too small or too large to read this way.
  render?: { width: number; pixels: Pixels }
}
const longSide = 1600
// The range review_design accepts.
const screenWidth = (n: number) => Math.min(7680, Math.max(160, Math.round(n)))
const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places
const inches = (n: number) => round(n, n < 1 ? 2 : 1)
const list = (words: string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1)

// The parts of PDFium that its wrapper does not type.
type Raw = {
  HEAPF32: Float32Array
  HEAP32: Int32Array
  wasmExports: { malloc(size: number): number; free(at: number): void }
  _FPDFPage_CountObjects(page: number): number
  _FPDFPage_GetObject(page: number, i: number): number
  _FPDFPageObj_GetType(object: number): number
  _FPDFPageObj_GetMatrix(object: number, out: number): number
  _FPDFFormObj_CountObjects(object: number): number
  _FPDFFormObj_GetObject(object: number, i: number): number
  _FPDFImageObj_GetImagePixelSize(object: number, width: number, height: number): number
  _FPDFPage_GetRotation(page: number): number
} & Record<
  | '_FPDFPage_GetMediaBox'
  | '_FPDFPage_GetCropBox'
  | '_FPDFPage_GetBleedBox'
  | '_FPDFPage_GetTrimBox',
  (page: number, left: number, bottom: number, right: number, top: number) => number
>
type Box = { left: number; bottom: number; right: number; top: number }
type Matrix = [number, number, number, number, number, number]
const imageObject = 3
const formObject = 5
const objectLimit = 20_000

function reader(raw: Raw, page: number, scratch: number) {
  const floats = (count: number) =>
    Array.from(raw.HEAPF32.subarray(scratch / 4, scratch / 4 + count))
  const box = (name: 'MediaBox' | 'CropBox' | 'BleedBox' | 'TrimBox'): Box | null => {
    const found = raw[`_FPDFPage_Get${name}`](page, scratch, scratch + 4, scratch + 8, scratch + 12)
    if (!found) return null
    const [left, bottom, right, top] = floats(4)
    return { left, bottom, right, top }
  }
  const matrix = (object: number): Matrix =>
    raw._FPDFPageObj_GetMatrix(object, scratch) ? (floats(6) as Matrix) : [1, 0, 0, 1, 0, 0]
  // Only scale and rotation matter for a printed size, so the offsets are left alone.
  const within = (inner: Matrix, outer: Matrix): Matrix => [
    inner[0] * outer[0] + inner[1] * outer[2],
    inner[0] * outer[1] + inner[1] * outer[3],
    inner[2] * outer[0] + inner[3] * outer[2],
    inner[2] * outer[1] + inner[3] * outer[3],
    0,
    0,
  ]
  let seen = 0
  function images(objects: number[], outer: Matrix, depth = 0): Placed[] {
    return objects.flatMap((object) => {
      if (++seen > objectLimit) return []
      const type = raw._FPDFPageObj_GetType(object)
      if (type !== imageObject && type !== formObject) return []
      const m = within(matrix(object), outer)
      if (type === formObject) {
        if (depth > 8) return []
        const count = raw._FPDFFormObj_CountObjects(object)
        const inner = Array.from({ length: count }, (_, i) => raw._FPDFFormObj_GetObject(object, i))
        return images(inner, m, depth + 1)
      }
      if (!raw._FPDFImageObj_GetImagePixelSize(object, scratch, scratch + 4)) return []
      const [width, height] = raw.HEAP32.subarray(scratch / 4, scratch / 4 + 2)
      const printed: [number, number] = [Math.hypot(m[0], m[1]) / 72, Math.hypot(m[2], m[3]) / 72]
      if (!width || !height || !printed[0] || !printed[1]) return []
      const ppi = Math.round(Math.min(width / printed[0], height / printed[1]))
      return [{ width, height, printed, ppi }]
    })
  }
  const count = raw._FPDFPage_CountObjects(page)
  return {
    box,
    images: () =>
      images(
        Array.from({ length: count }, (_, i) => raw._FPDFPage_GetObject(page, i)),
        [1, 0, 0, 1, 0, 0],
      ),
  }
}

// Which trim edges have something other than white paper against them.
function inkedEdges(render: { width: number; height: number; data: Uint8Array }, inset: Box) {
  const { width, height, data } = render
  const left = Math.round(inset.left * width)
  const right = Math.round((1 - inset.right) * width) - 1
  const top = Math.round(inset.top * height)
  const bottom = Math.round((1 - inset.bottom) * height) - 1
  const inked = (x: number, y: number) => {
    const [r, g, b, alpha] = data.subarray((y * width + x) * 4)
    return 255 - ((255 - Math.min(r, g, b)) * alpha) / 255 < 245
  }
  const share = (length: number, at: (i: number) => boolean) => {
    let hits = 0
    for (let i = 0; i < length; i++) if (at(i)) hits++
    return hits / length
  }
  // Two pixels in, since antialiasing can lighten the outermost one.
  const edges = {
    left: share(bottom - top, (i) => inked(left + 2, top + i)),
    right: share(bottom - top, (i) => inked(right - 2, top + i)),
    top: share(right - left, (i) => inked(left + i, top + 2)),
    bottom: share(right - left, (i) => inked(left + i, bottom - 2)),
  }
  return Object.entries(edges).flatMap(([edge, amount]) => (amount > 0.005 ? [edge] : []))
}

const none = { left: 0, right: 0, top: 0, bottom: 0 }
const wantedBleed = 0.125
function bleedCheck(edges: string[], bleed: number, sized: boolean): FileCheck {
  if (!edges.length)
    return { id: 'bleed', status: 'ok', detail: 'Nothing reaches the edge, so no bleed is needed.' }
  const where = `The artwork reaches the ${list(edges)} edge${edges.length > 1 ? 's' : ''}`
  return bleed >= wantedBleed - 0.01
    ? {
        id: 'bleed',
        status: 'ok',
        detail: `${where} and the PDF has ${inches(bleed)} in of bleed.`,
      }
    : {
        id: 'bleed',
        status: 'issue',
        detail:
          `${where}, but the PDF has ${bleed > 0.01 ? `only ${inches(bleed)} in of` : 'no'} bleed. ` +
          `That is fine on a home printer. A print shop usually needs ${wantedBleed} in on every side.` +
          (sized
            ? ''
            : ' If this page already includes bleed, add the final size to the task and check it again.'),
      }
}

// Briefs ask for a page with the bleed included, and many tools can't mark where the paper is cut.
// The size in the task shows how much of such a page is bleed.
function unmarkedBleed(page: number[], task: string) {
  const sheet = sheetSize(task)
  if (!sheet) return 0
  const wanted = [sheet.width, sheet.height].sort((a, b) => a - b)
  const [short, long] = [...page].sort((a, b) => a - b).map((n, i) => (n - wanted[i]) / 2)
  return short > 0.02 && short <= 0.5 && Math.abs(short - long) < 0.02 ? Math.min(short, long) : 0
}

function sharpnessCheck(placed: Placed[], page: number[]): FileCheck {
  if (!placed.length)
    return { id: 'sharpness', status: 'ok', detail: 'No photos or images are placed on the page.' }
  // Bigger sheets are read from further away.
  const wanted = Math.max(...page) > 20 ? 100 : 200
  const soft = placed.filter((p) => p.ppi < wanted).sort((a, b) => a.ppi - b.ppi)
  const describe = (p: Placed) =>
    `${p.width} × ${p.height} px printed ${inches(p.printed[0])} × ${inches(p.printed[1])} in (${p.ppi} ppi)`
  return soft.length
    ? {
        id: 'sharpness',
        status: 'issue',
        detail:
          `${soft.length} of ${placed.length} placed images may look soft in print. ` +
          soft.slice(0, 3).map(describe).join('. ') +
          `. Aim for at least ${wanted} ppi at this page size.`,
      }
    : {
        id: 'sharpness',
        status: 'ok',
        detail: `The softest of ${placed.length} placed images prints at ${Math.min(...placed.map((p) => p.ppi))} ppi.`,
      }
}

type Size = { width: number; height: number }
// The file an agent downloads never exceeds 2,400 px on its long side.
function placedAs({ width, height }: Size, placed: Placed[]) {
  const fit = Math.min(1, 2400 / Math.max(width, height))
  return placed.find(
    (p) => p.width === Math.round(width * fit) && p.height === Math.round(height * fit),
  )
}
function logoCheck(
  logos: LogoFile[],
  placed: Placed[] | null,
  pageWidth: number,
  task: string,
): FileCheck[] {
  if (!logos.length) return []
  const check = (status: FileCheck['status'], detail: string): FileCheck[] => [
    { id: 'logo', status, detail },
  ]
  const at = (p: Placed) =>
    `${inches(p.printed[0])} in wide, ${Math.round((p.printed[0] / pageWidth) * 100)}% of the page`
  const files = logos.flatMap((logo) => {
    const spot = placed && placedAs(logo, placed)
    return spot ? [{ logo, spot }] : []
  })
  const logo = files[0]?.logo ?? logos[0]
  const spot = files[0]?.spot
  // A second file with the logo's name is easy to pick up by mistake.
  const twin = spot
    ? undefined
    : logos.flatMap((l) => l.twins).flatMap((t) => (placed && placedAs(t, placed)) ?? [])[0]
  if (twin)
    return check(
      'issue',
      `The piece uses a ${twin.width} × ${twin.height} px file with the logo’s name, not the logo marked in Slopless (${logo.width} × ${logo.height} px). It is placed ${at(twin)}. Swap in the marked file.`,
    )
  const used = spot ? `The marked logo file is placed ${at(spot)}. ` : ''
  // The same limit as the warning in the brief, so the two never disagree.
  const fit = logoFit(logo, task, !!printMedium(task))
  if (fit?.small && (spot || !logo.vector)) {
    const widest = Math.max(0, ...logo.twins.map((t) => t.width))
    return check(
      'issue',
      used +
        `The logo marked in Slopless is only ${fit.size}. ${fit.limit}. ` +
        (logo.vector
          ? 'Its saved original is an SVG that stays sharp at any size. Place that file instead.'
          : widest > logo.width * 1.5
            ? `The project also has a ${widest} px file with the same name. If it is the same logo, mark that one instead.`
            : 'Upload a larger file and mark it as the logo.'),
    )
  }
  if (spot) return check('ok', used.trim())
  return placed
    ? check(
        'unknown',
        'The marked logo file was not found as a placed image. It may be a vector, resized or merged into the artwork. Compare it by eye.',
      )
    : []
}

async function inspectPdf(bytes: Buffer, task: string, logos: LogoFile[]): Promise<Inspected> {
  const { PDFiumLibrary } = await import('@hyzyla/pdfium')
  const library = await PDFiumLibrary.init()
  try {
    const document = await library.loadDocument(bytes).catch(() => {
      throw new Problem(422, 'This PDF could not be opened. Remove any password and try again.')
    })
    try {
      const pages = document.getPageCount()
      const page = document.getPage(0)
      const { module, pageIdx } = page as unknown as { module: Raw; pageIdx: number }
      const { originalWidth: width, originalHeight: height } = page.getOriginalSize()
      if (!(width > 0 && height > 0)) throw new Problem(422, 'This PDF page is empty.')
      const scale = longSide / Math.max(width, height)
      const render = await page.render({ scale, render: 'bitmap' })
      const scratch = module.wasmExports.malloc(32)
      const read = reader(module, pageIdx, scratch)
      const media = read.box('MediaBox')
      const shown = read.box('CropBox') ?? media
      const trim = read.box('TrimBox') ?? shown
      const outer = read.box('BleedBox') ?? media
      const placed = read.images()
      // A turned page would need its boxes turned too. Measure the whole page instead.
      const turned = module._FPDFPage_GetRotation(pageIdx) !== 0
      module.wasmExports.free(scratch)
      const measured = !turned && trim && shown && trim.right > trim.left && trim.top > trim.bottom
      const span = shown && { w: shown.right - shown.left, h: shown.top - shown.bottom }
      const inset =
        measured && span
          ? {
              left: Math.max(0, (trim.left - shown.left) / span.w),
              right: Math.max(0, (shown.right - trim.right) / span.w),
              top: Math.max(0, (shown.top - trim.top) / span.h),
              bottom: Math.max(0, (trim.bottom - shown.bottom) / span.h),
            }
          : none
      const bleed =
        measured && outer
          ? Math.min(
              trim.left - outer.left,
              trim.bottom - outer.bottom,
              outer.right - trim.right,
              outer.top - trim.top,
            ) / 72
          : 0
      const full = measured
        ? [(trim.right - trim.left) / 72, (trim.top - trim.bottom) / 72]
        : [width / 72, height / 72]
      const print = !!printMedium(task)
      const marked = Object.values(inset).some((n) => n > 0)
      const extra = print && !marked && bleed < 0.01 ? unmarkedBleed(full, task) : 0
      const sheet = full.map((n) => n - extra * 2)
      const cut = extra
        ? {
            left: extra / full[0],
            right: extra / full[0],
            top: extra / full[1],
            bottom: extra / full[1],
          }
        : inset
      return {
        format: 'pdf',
        size: sheet.map((n) => round(n, 2)).join(' × ') + ' in',
        render: {
          width: screenWidth(full[0] * 96),
          pixels: await measurePixels(
            sharp(render.data, {
              raw: { width: render.width, height: render.height, channels: 4 },
            }),
          ),
        },
        checks: [
          ...(print
            ? [bleedCheck(inkedEdges(render, cut), Math.max(0, bleed, extra), !!sheetSize(task))]
            : []),
          ...(print ? [sharpnessCheck(placed, sheet)] : []),
          ...logoCheck(logos, placed, sheet[0], task),
          ...(pages > 1
            ? [
                {
                  id: 'pages' as const,
                  status: 'unknown' as const,
                  detail: `Only the first of ${pages} pages was measured. Send the others one at a time.`,
                },
              ]
            : []),
        ],
      }
    } finally {
      document.destroy()
    }
  } finally {
    library.destroy()
  }
}

// A 4 MB file can unpack into far more pixels than any poster needs.
const readable = 60_000_000
async function inspectImage(bytes: Buffer, task: string, logos: LogoFile[]): Promise<Inspected> {
  const problem = new Problem(422, 'Send a valid PDF, PNG, JPEG or WebP.')
  try {
    const { format, autoOrient } = await sharp(bytes).metadata()
    if (!['png', 'jpeg', 'webp'].includes(format)) throw problem
    const { width, height } = autoOrient
    const print = printSize({ width, height }, task)
    return {
      format,
      size: width + ' × ' + height + ' px',
      ...(Math.min(width, height) >= 48 &&
        width * height <= readable && {
          render: {
            width: screenWidth(width),
            pixels: await measurePixels(sharp(bytes, { limitInputPixels: readable })),
          },
        }),
      checks: [
        ...(print
          ? [
              {
                id: 'bleed' as const,
                status: 'unknown' as const,
                detail:
                  'A flat image has no trim or bleed to measure. Send the print PDF for that.',
              },
              {
                id: 'sharpness' as const,
                status: /too low/.test(print) ? ('issue' as const) : ('unknown' as const),
                detail: print,
              },
            ]
          : []),
        ...logoCheck(logos, null, 1, task),
      ],
    }
  } catch {
    throw problem
  }
}

export const inspectFile = (bytes: Buffer, task: string, logos: LogoFile[]) =>
  bytes.subarray(0, 1024).includes('%PDF-')
    ? inspectPdf(bytes, task, logos)
    : inspectImage(bytes, task, logos)
