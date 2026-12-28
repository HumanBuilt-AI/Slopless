import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { strToU8, zipSync } from 'fflate'
import { filename, handoff, issues, type Portable } from './portable'

export type Attachment = { preview: Uint8Array; file?: Uint8Array }
export type Files = Map<string, Attachment>
export const missingFiles = (p: Portable, files: Files) =>
  p.assets.filter((a) => !files.get(a.id)?.file).map((a) => a.id)

export async function briefPDF(p: Portable, files: Files) {
  const doc = await PDFDocument.create()
  doc.setTitle(p.project + ' · Creative brief')
  const normal = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.16, 0.14, 0.13),
    clay = rgb(0.55, 0.29, 0.17)
  function start(section: string) {
    const page = doc.addPage([612, 792])
    page.drawText('Slopless', { x: 44, y: 744, font: bold, size: 16, color: ink })
    page.drawText(section + '   /   ' + String(doc.getPageCount()).padStart(2, '0'), {
      x: 434,
      y: 745,
      font: bold,
      size: 10,
      color: clay,
    })
    page.drawLine({
      start: { x: 44, y: 728 },
      end: { x: 568, y: 728 },
      thickness: 0.6,
      color: clay,
    })
    return page
  }
  let page = start('CREATIVE BRIEF'),
    y = 693
  // Keep text selectable. A browser-rendered line preserves characters outside WinAnsi.
  async function paragraph(value: string, size = 11, heading = false) {
    const font = heading ? bold : normal
    const text = value.replace(/[\x00-\x1f]/g, ' ')
    let ctx: CanvasRenderingContext2D | null = null
    try {
      font.encodeText(text)
    } catch {
      const canvas = document.createElement('canvas')
      canvas.width = 1600
      canvas.height = Math.ceil(size * 5)
      ctx = canvas.getContext('2d')!
      ctx.scale(3, 3)
      ctx.font = (heading ? 'bold ' : '') + size + 'px sans-serif'
    }
    const width = (s: string) => (ctx ? ctx.measureText(s).width : font.widthOfTextAtSize(s, size))
    const lines: string[] = []
    let line = ''
    for (const word of text.split(/(\s+)/)) {
      if (line && width(line + word) > 520) {
        lines.push(line)
        line = ''
      }
      if (width(word) > 520) {
        for (const c of word) {
          if (width(line + c) > 520) {
            lines.push(line)
            line = ''
          }
          line += c
        }
      } else line += word
    }
    if (line) lines.push(line)
    for (const [i, l] of lines.entries()) {
      if (y < 47 + (heading && !i ? 30 : 0)) {
        page = start('CREATIVE BRIEF')
        y = 693
      }
      if (ctx) {
        ctx.clearRect(0, 0, 540, size * 2)
        ctx.fillText(l, 0, size)
        const im = await doc.embedPng(ctx.canvas.toDataURL())
        page.drawImage(im, {
          x: 44,
          y: y - size * 0.65,
          width: im.width / 3,
          height: im.height / 3,
        })
      } else page.drawText(l, { x: 44, y, size, font, color: heading ? clay : ink })
      y -= size * 1.4
    }
    y -= text ? 3 : 8
  }
  const lines = handoff(p, missingFiles(p, files)).split('\n')
  for (const [i, line] of lines.entries()) {
    const heading =
      i < 2 ||
      /^(Brand guidelines ·|Attachments to verify|Copy rules$|Direction —|References$|Design checks$|Preflight$|Best format —)/.test(
        line,
      )
    await paragraph(line, i === 0 ? 20 : i === 1 ? 15 : heading ? 12 : 11, heading)
  }
  for (const [i, a] of p.assets.entries()) {
    const f = files.get(a.id)
    if (!f) continue
    const image = await doc.embedJpg(f.preview)
    page = start('VISUAL REFERENCE')
    y = 690
    await paragraph(a.title, 18, true)
    await paragraph(a.role + '   /   ' + filename(a, i) + (f.file ? '' : ' (preview only)'), 11)
    const dims = image.scaleToFit(524, Math.min(478, y - 170))
    page.drawImage(image, { x: (612 - dims.width) / 2, y: y - dims.height - 8, ...dims })
    y -= dims.height + 35
    if (a.focus.length) await paragraph('Focus — ' + a.focus.join(', '), 11, true)
    if (a.note) await paragraph(a.note)
    if (a.purpose?.borrow) await paragraph('Borrow — ' + a.purpose.borrow)
    if (a.purpose?.avoid) await paragraph('Avoid — ' + a.purpose.avoid)
  }
  return doc.save()
}

export async function briefZip(p: Portable, files: Files) {
  const missing = missingFiles(p, files)
  // Plain text avoids active Markdown, embedded HTML and remote tracking pixels.
  const entries: Record<string, Uint8Array> = {
    'Brief.txt': strToU8(handoff(p, missing)),
    'Brief.pdf': await briefPDF(p, files),
  }
  if (p.guidelines) entries['Brand/Guidelines.txt'] = strToU8(p.guidelines)
  const assets = p.assets.map((a, i) => {
    const f = files.get(a.id)
    const file = f?.file
      ? (a.role === 'Official logo' ? 'Brand/' : 'References/') + filename(a, i)
      : null
    if (file && f?.file) entries[file] = f.file
    return {
      ...a,
      priority: i + 1,
      file,
      status: !file ? 'missing' : a.original ? 'original' : 'preview',
    }
  })
  entries['manifest.json'] = strToU8(
    JSON.stringify(
      {
        version: 1,
        project: p.project,
        direction: p.direction,
        warnings: issues(p, missing),
        assets,
      },
      null,
      2,
    ),
  )
  return zipSync(entries, { level: 0 })
}
