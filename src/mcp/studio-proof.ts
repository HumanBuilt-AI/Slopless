import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import sharp from 'sharp'
import { studioDocument } from '../lib/studio'
import type { Portable } from '../lib/portable'

// A transient review image. The retained image and edit source stay text-free.
// Only glyph paths from bundled fonts are interpolated, never raw copy or asset URLs.
export async function studioProof(p: Portable | undefined, data: string) {
  if (!p?.studio) return
  try {
    const {
      copy,
      boards: [b],
    } = studioDocument.parse(p.studio).layout
    if (!copy.some(Boolean) || copy.join('').length > 1000) return
    const k = Math.min(1, 1024 / Math.max(b.width, b.height))
    const width = Math.round(b.width * k),
      height = Math.round(b.height * k)
    const faces = new Map<string, ReturnType<typeof fontkit.create>>()
    let paths = ''
    for (const [i, line] of b.lines.entries()) {
      if (!copy[i]) continue
      if (line.inlineGap !== undefined) return
      const poster = line.font === 'Bricolage Poster'
      const key = poster ? 'poster' : 'fallback'
      let face = faces.get(key)
      if (!face) {
        const file = poster
          ? join(process.cwd(), 'public/fonts/bricolage-poster.ttf')
          : join(process.cwd(), 'public/brief-fonts/figtree700.ttf')
        face = fontkit.create(await readFile(file))
        faces.set(key, face)
      }
      const run = face.layout(copy[i])
      const scale = line.size / face.unitsPerEm
      let x = (line.x * b.width) / 100
      for (const [j, g] of run.glyphs.entries()) {
        if (!g.id) return
        const pos = run.positions[j]
        const d = g.path.toSVG()
        if (d)
          paths +=
            '<path fill="' +
            line.color +
            '" transform="translate(' +
            (x + pos.xOffset * scale) +
            ' ' +
            ((line.y * b.height) / 100 - pos.yOffset * scale) +
            ') scale(' +
            scale +
            ' ' +
            -scale +
            ')" d="' +
            d +
            '"/>'
        x += pos.xAdvance * scale + line.tracking
      }
    }
    if (!paths) return
    const start = b.shadeEdge === 'bottom' ? 1 : 0
    const shade = b.shade
      ? '<defs><linearGradient id="fade" x1="0" x2="0" y1="' +
        start +
        '" y2="' +
        (start ? 0.45 : 0.55) +
        '"><stop stop-opacity="' +
        b.shade / 100 +
        '"/><stop offset="53%" stop-opacity="' +
        b.shade / 125 +
        '"/><stop offset="1" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#fade)"/>'
      : ''
    const overlay = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        width +
        '" height="' +
        height +
        '" viewBox="0 0 ' +
        b.width +
        ' ' +
        b.height +
        '">' +
        shade +
        paths +
        '</svg>',
    )
    const bytes = await sharp(Buffer.from(data, 'base64'))
      .resize(width, height, { fit: 'cover' })
      .flatten({ background: b.paper })
      .composite([{ input: overlay }])
      .webp({ quality: 88 })
      .toBuffer()
    if (bytes.length > 500000) return
    return {
      data: bytes.toString('base64'),
      note:
        'Studio composition proof. ' +
        (faces.has('fallback')
          ? 'System faces use a Figtree substitute. Judge hierarchy and placement, not exact font metrics. '
          : '') +
        (b.logo ? 'The separate logo is omitted. Do not penalize its absence.' : ''),
    }
  } catch {
    // Missing font or unsupported shaping must not consume another generation.
    return
  }
}
