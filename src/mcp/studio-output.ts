import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { briefInput, titleFor, type BriefInput } from '../lib/briefs'
import type { Portable } from '../lib/portable'
import { editorial } from '../lib/publication'
import { compose, treatment } from './compose'
import { type ArtDirection, studioDocument } from '../lib/studio'

export const layerRule =
  'Generate only the background artwork. No words, lettering, numbers, logos, watermarks or placeholder glyphs. Studio will add typography and brand marks separately. Ignore any conflicting typesetting directions.'

function fields(p: Portable) {
  if (!p.publication) throw Error('Missing Studio publication.')
  return editorial(p.publication, p.guidelines)
}

export function artPrompt(prompt: string, p: Portable, plan?: ArtDirection) {
  let subject = prompt
  for (const copy of fields(p).copy) {
    for (const part of [copy, ...copy.split('\n')]) {
      if (part.trim()) subject = subject.replaceAll(part, '[reserved for Studio]')
    }
  }
  return (
    subject +
    '\n' +
    layerRule +
    ' Keep the ' +
    treatment(p, plan).anchor +
    ' quiet for live typography. Place the focal subject outside that area.'
  )
}

export async function design(
  p: Portable,
  id: string,
  attempt: number,
  data: string,
  name?: string,
  plan?: ArtDirection,
): Promise<BriefInput> {
  const { specs, copy } = fields(p)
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
  const logos = p.assets.filter((a) => a.role === 'Official logo' && a.original && !a.still)
  const logo = logos.length === 1 ? logos[0].id : ''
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
  const { lines, styles, shade, shadeEdge } = compose(p, plan, width, height, pixels, !!logo)
  const studio = studioDocument.parse({
    version: 1,
    reviewOnOpen: true,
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
          shadeEdge,
          lines: styles,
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
