import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { briefInput, titleFor, type BriefInput } from '../lib/briefs'
import type { Portable } from '../lib/portable'
import { editorial } from '../lib/publication'
import { lineAt, studioDocument } from '../lib/studio'

export const layerRule =
  'Generate only the background artwork. Leave the upper third quiet for live type. No words, lettering, numbers, logos, watermarks or placeholder glyphs. Studio will add typography and brand marks separately. Ignore any conflicting typesetting directions.'

function fields(p: Portable) {
  if (!p.publication) throw Error('Missing Studio publication.')
  return editorial(p.publication, p.guidelines)
}

export function artPrompt(prompt: string, p: Portable) {
  let subject = prompt
  for (const copy of fields(p).copy) {
    for (const part of [copy, ...copy.split('\n')]) {
      if (part.trim()) subject = subject.replaceAll(part, '[reserved for Studio]')
    }
  }
  return subject + '\n' + layerRule
}

// Retain intentional line breaks and split long sentences only at whitespace.
// Merge the tail into a single editable layer if a brief exhausts the layer budget.
function wrap(copy: string[]) {
  const lines = copy
    .flatMap((t) => t.split(/\r?\n/))
    .flatMap((t) => t.split(/(?<=[.!?]) (?=[A-Z])/))
    .flatMap((t) => {
      const out: string[] = []
      while (t.length > 25) {
        const i = t.lastIndexOf(' ', 22)
        if (i <= 0) break
        out.push(t.slice(0, i))
        t = t.slice(i + 1)
      }
      return [...out, t]
    })
  if (lines.length > 24) lines.splice(23, Infinity, lines.slice(23).join(' '))
  return lines.length ? lines : ['']
}

export async function design(
  p: Portable,
  id: string,
  attempt: number,
  data: string,
  name?: string,
): Promise<BriefInput> {
  const { specs, copy, fonts } = fields(p)
  const { width: w, height: h } = await sharp(Buffer.from(data, 'base64')).metadata()
  const px = specs.match(/\b(\d{2,4})\s*[×x]\s*(\d{2,4})\s*(?:px|$|\/)/i)
  const ratio = specs.match(/\b(\d{1,2}):(\d{1,2})\b/)
  const valid = (n: number) => n >= 64 && n <= 4096
  let width = Math.max(64, w),
    height = Math.max(64, h)
  if (px && valid(+px[1]) && valid(+px[2])) {
    width = +px[1]
    height = +px[2]
  } else if (ratio && +ratio[1] && +ratio[2]) {
    const scale = Math.min(
      Math.max(width, height) / Math.max(+ratio[1], +ratio[2]),
      4096 / Math.max(+ratio[1], +ratio[2]),
    )
    width = Math.max(64, Math.round(scale * +ratio[1]))
    height = Math.max(64, Math.round(scale * +ratio[2]))
  }
  if (!px && !ratio && /\binstagram\s+(?:feed\s+)?post\b/i.test(p.publication!.task)) {
    width = 1080
    height = 1350
  }
  const lines = wrap(copy)
  const logos = p.assets.filter((a) => a.role === 'Official logo' && a.original && !a.still)
  const logo = logos.length === 1 ? logos[0].id : ''
  const step = Math.min(0.1, 0.29 / lines.length)
  const title = titleFor(name || copy[0] || p.publication!.task)
  const source = { id, attempt }
  // Read the same centered crop as the canvas, keeping the actual artwork unchanged.
  const sample = await sharp(Buffer.from(data, 'base64'))
    .resize(
      Math.max(1, Math.round((128 * width) / Math.max(width, height))),
      Math.max(1, Math.round((128 * height) / Math.max(width, height))),
      { fit: 'cover' },
    )
    .png()
    .toBuffer()
  const pixels = await sharp(sample)
    .resize(64, 64, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer()
  let dark = 0,
    bright = 0
  for (let y = 3; y < 22; y++)
    for (let x = 4; x < 58; x++) {
      const k = 3 * (64 * y + x)
      const light = pixels[k] * 0.299 + pixels[k + 1] * 0.587 + pixels[k + 2] * 0.114
      if (light < 120) dark++
      if (light > 155) bright++
    }
  const shade = lines.some(Boolean) && dark > 60 && bright > 60 ? 65 : undefined
  const studio = studioDocument.parse({
    version: 1,
    source,
    layout: {
      copy: lines,
      boards: [
        {
          width,
          height,
          title,
          art: { kind: 'history', ...source },
          shade,
          paper: '#faf8f0',
          logo,
          mark: { x: 77, y: 5, size: 17 },
          lines: lines.map((t, i) => {
            const y = 4 + (i + 0.8) * step * 100
            const font =
              fonts.find((f) =>
                [
                  'Bricolage Poster',
                  'Georgia',
                  'Arial',
                  'Impact',
                  'monospace',
                  'system-ui',
                ].includes(f.name),
              )?.name ?? 'system-ui'
            return {
              ...lineAt(i, width, height),
              y: Number(y.toFixed(2)),
              font,
              color: shade || dark > bright ? '#fffdf6' : '#171714',
              size: Math.max(
                1,
                Math.floor(
                  Math.min(
                    height * step * 0.76,
                    (width * (logo ? 0.65 : 0.88)) / Math.max(1, t.length * 0.72),
                  ),
                ),
              ),
            }
          }),
        },
      ],
    },
  })
  return briefInput.parse({
    id: randomUUID(),
    project: p.project,
    title,
    direction: p.direction,
    text: p.text,
    task: p.publication!.task,
    images: p.assets.map(({ id, title }) => ({ id, title, preview: false })),
    choices: { mode: 'auto', override: '', selected: [], excluded: [] },
    portable: { ...p, studio },
  })
}
