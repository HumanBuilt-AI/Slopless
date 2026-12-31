import type { Portable } from '../lib/portable'
import { editorial } from '../lib/publication'
import { artDirection, type ArtDirection, type Board } from '../lib/studio'

const offer = /(?:^| )((?:[$€£]\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?%)(?: off)?)(?= |$)/i
const faces = artDirection.shape.headline.options
function face(name: string) {
  if (/^Bricolage Grotesque\b/i.test(name)) return 'Bricolage Poster' as const
  return faces.find((f) => f.toLowerCase() === name.toLowerCase())
}

export function treatment(p: Portable, plan?: ArtDirection): ArtDirection {
  const pub = p.publication!
  const { fonts, copy } = editorial(pub, p.guidelines)
  const traits = [p.guidelines, p.direction, pub.prefer, ...pub.decisions].join(' ')
  const chosen = fonts.map((f) => face(f.name)).filter((f) => !!f)
  const serif = /\b(serif|literary|classic|heritage)\b/i.test(traits.replace(/sans[ -]serif/gi, ''))
  const bold = /\b(bold|expressive|playful|display)\b/i.test(traits)
  return {
    headline:
      chosen[0] ?? plan?.headline ?? (serif ? 'Georgia' : bold ? 'Bricolage Poster' : 'system-ui'),
    supporting: chosen[1] ?? chosen[0] ?? plan?.supporting ?? 'system-ui',
    scale:
      plan?.scale ?? (/\b(quiet|restrained|understated)\b/i.test(traits) ? 'restrained' : 'bold'),
    emphasis: plan?.emphasis ?? (copy.some((t) => offer.test(t)) ? 'offer' : 'headline'),
    anchor: plan?.anchor ?? 'top left',
  }
}

// Only split at existing boundaries. Text supplied by the director never enters copy.
function split(copy: string[], mode: ArtDirection['emphasis']) {
  const lines: string[] = []
  for (const block of copy.flatMap((t) => t.split(/\r?\n/))) {
    const m = mode === 'offer' ? offer.exec(block) : null
    const start = m ? m.index + m[0].length - m[1].length : 0
    const parts = m
      ? [block.slice(0, Math.max(0, start - 1)), m[1], block.slice(start + m[1].length + 1)].filter(
          Boolean,
        )
      : [block]
    for (let t of parts.flatMap((s) => s.split(/(?<=[.!?]) (?=[A-Z])/))) {
      while (t.length > 28) {
        const i = t.lastIndexOf(' ', 22)
        if (i <= 0) break
        lines.push(t.slice(0, i))
        t = t.slice(i + 1)
      }
      lines.push(t)
    }
  }
  if (lines.length > 24) lines.splice(23, Infinity, lines.slice(23).join(' '))
  return lines.length ? lines : ['']
}

type Font = ArtDirection['headline']
function measure(t: string, font: Font) {
  // Conservative advances in em. Reserve more room for wide and non-Latin glyphs.
  return Array.from(t).reduce(
    (n, c) =>
      n +
      (font === 'monospace'
        ? 0.63
        : /[MW@%]|[^\x00-\xff]/.test(c)
          ? 1.1
          : /[ il.,!']/i.test(c)
            ? 0.37
            : /[A-Z]/.test(c)
              ? 0.81
              : 0.68),
    0,
  )
}

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b
function ink(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return luma(n >> 16, (n >> 8) & 255, n & 255)
}

export function compose(
  p: Portable,
  plan: ArtDirection | undefined,
  width: number,
  height: number,
  pixels: Buffer,
  logo: boolean,
) {
  const { copy, colors } = editorial(p.publication!, p.guidelines)
  const dir = treatment(p, plan)
  const lines = split(copy, dir.emphasis)
  const hero = Math.max(0, dir.emphasis === 'offer' ? lines.findIndex((t) => offer.test(t)) : 0)
  const balanced = dir.emphasis === 'balanced'
  const luminance = Array.from({ length: 4096 }, (_, k) =>
    luma(pixels[3 * k], pixels[3 * k + 1], pixels[3 * k + 2]),
  )
  const choices = artDirection.shape.anchor.options.flatMap((anchor) =>
    [0, 0.065].map((inset) => {
      const bottom = anchor.startsWith('bottom')
      const right = anchor.endsWith('right')
      const span = logo && !bottom ? 0.61 : dir.scale === 'bold' ? 0.73 : 0.6
      const x = right ? 0.94 - span : 0.06
      const rows = lines.map((t, i) => {
        const main = balanced || i === hero
        const font = main ? dir.headline : dir.supporting
        const size = Math.min(
          (width * span) / Math.max(1, measure(t, font)),
          Math.min(width, height) *
            (balanced ? 0.088 : main ? (dir.scale === 'bold' ? 0.2 : 0.139) : 0.058),
        )
        return { font, size }
      })
      const total = rows.reduce((n, r) => n + r.size * 1.19, 0)
      const factor = Math.min(1, (height * 0.34) / total)
      const depth = (total * factor) / height
      const y = bottom ? 0.94 - depth - inset : 0.06 + inset
      const extent = Math.min(
        span,
        Math.max(
          ...rows.map(
            ({ size, font }, i) =>
              ((measure(lines[i], font) * size * factor) / width) *
              (font === 'Bricolage Poster' ? 0.66 : 0.94),
          ),
        ),
      )
      const sample: number[] = []
      let edge = 0
      for (let j = Math.floor(y * 64); j < (y + depth) * 64; j++) {
        for (let i = Math.floor(x * 64); i < (x + Math.max(0.01, extent)) * 64; i++) {
          const k = j * 64 + i,
            v = luminance[k]
          sample.push(v)
          edge += Math.abs(v - luminance[k - 1]) + Math.abs(v - luminance[k - 64])
        }
      }
      sample.sort((a, b) => a - b)
      const low = sample[Math.floor(sample.length * 0.02)],
        high = sample[Math.floor(sample.length * 0.98)]
      const contrast = Math.max(low, 255 - high)
      // Prefer the planned area, then move if the crop is busy, low contrast or occupied.
      const score =
        contrast -
        (3 * edge) / sample.length +
        (anchor === dir.anchor ? 50 : 0) -
        inset * 120 -
        (logo && right && !bottom ? 500 : 0)
      return { score, low, high, x, y, rows, factor, bottom }
    }),
  )
  const best = choices.sort((a, b) => b.score - a.score)[0]
  const shade = lines.some(Boolean) && best.low < 143 && best.high > 96 ? 78 : undefined
  const light = !!shade || best.low < 255 - best.high
  const palette = colors
    .map((c) => c.hex)
    .filter((hex) => (light ? ink(hex) > 218 : ink(hex) < best.low - 130))
  const color = palette[0] ?? (light ? '#fffdf6' : '#171714')
  let cursor = best.y
  const styles: Board['lines'] = best.rows.map(({ font, size }, i) => {
    const px = Math.max(1, Math.floor(size * best.factor))
    const y = cursor + (px * 0.93) / height
    cursor += (size * best.factor * 1.19) / height
    return {
      font,
      size: px,
      x: Number((best.x * 100).toFixed(2)),
      y: Number((y * 100).toFixed(2)),
      tracking:
        i === hero && font !== 'monospace' && font !== 'Bricolage Poster'
          ? -Math.min(100, Math.round(px * 0.025))
          : 0,
      color: i === hero ? (palette[1] ?? color) : color,
    }
  })
  return { lines, styles, shade, shadeEdge: best.bottom ? 'bottom' : 'top' }
}
