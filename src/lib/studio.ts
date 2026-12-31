import { z } from 'zod'
import { editorial } from './publication'
import type { Portable } from './portable'
import type { Files } from './brief-files'

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const pos = z.number().min(-200).max(300)
const dimension = z.number().int().min(64).max(4096)
const font = z.enum(['Bricolage Poster', 'Impact', 'Arial', 'Georgia', 'monospace', 'system-ui'])
// A director chooses a treatment, never the wording, assets or raw canvas coordinates.
export const artDirection = z.strictObject({
  headline: font,
  supporting: font,
  anchor: z.enum(['top left', 'top right', 'bottom left', 'bottom right']),
  emphasis: z.enum(['offer', 'headline', 'balanced']),
  scale: z.enum(['bold', 'restrained']),
})
export type ArtDirection = z.infer<typeof artDirection>
const layer = z.object({
  x: pos,
  y: pos,
  size: z.number().min(1).max(4096),
  tracking: z.number().min(-100).max(500),
  color,
  // Inline text shares the previous baseline. X is an offset from the next word position.
  inlineGap: z.number().min(-1).max(2).optional(),
  font,
})
const board = z.object({
  title: z.string().max(100).optional(),
  width: dimension,
  height: dimension,
  paper: color,
  shadeEdge: z.enum(['top', 'bottom']).optional(),
  shade: z.number().min(0).max(100).optional(),
  art: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('asset'), id: z.string() }),
      z.object({ kind: z.literal('history'), id: z.uuid(), attempt: z.number().int().positive() }),
    ])
    .nullable(),
  logo: z.string(),
  mark: z.object({ x: pos, y: pos, size: z.number().min(1).max(100) }),
  lines: z.array(layer).min(1).max(24),
})
export const layout = z
  .object({
    copy: z.array(z.string().max(1500)).min(1).max(24),
    boards: z.array(board).min(1).max(12),
  })
  .refine((d) => d.boards.every((b) => b.lines.length === d.copy.length))
// Version the initial design separately from subsequent user revisions.
export const studioDocument = z
  .object({
    version: z.literal(1),
    reviewOnOpen: z.boolean().optional(),
    source: z.object({ id: z.uuid(), attempt: z.number().int().min(1).max(10) }),
    layout,
  })
  .refine(({ source, layout }) =>
    layout.boards.every(
      ({ art }) =>
        art?.kind === 'history' && art.id === source.id && art.attempt === source.attempt,
    ),
  )
export type Layout = z.infer<typeof layout>
export type Board = Layout['boards'][number]
export function originalAssets(p: Portable, files: Files) {
  return p.assets.filter(
    (a) =>
      (a.role === 'Required image' || a.role === 'Official logo') &&
      a.original &&
      !a.still &&
      files.get(a.id)?.file?.length,
  )
}
export function lineAt(i: number, w: number, h: number): Board['lines'][number] {
  return {
    x: 6,
    y: Math.min(94, 15 + i * 11),
    size: Math.round(Math.min(w, h) * 0.085),
    tracking: 0,
    color: '#232720',
    font: 'system-ui',
  }
}
export function start(p: Portable, files: Files): Layout {
  if (p.studio) return structuredClone(p.studio.layout)
  const fields = p.publication && editorial(p.publication, p.guidelines)
  const dims = fields?.specs.match(/\b(\d{2,4})\s*[×x]\s*(\d{2,4})\s*(?:px|$|\/)/i)
  const width = dimension.safeParse(Number(dims?.[1])).data ?? 1080
  const height = dimension.safeParse(Number(dims?.[2])).data ?? 1350
  const copy = fields?.copy.length ? fields.copy.flatMap((t) => t.split('\n')) : ['']
  const assets = originalAssets(p, files),
    logos = assets.filter((a) => a.role === 'Official logo'),
    art = assets.filter((a) => a.role === 'Required image')
  const boards = (art.length ? art : [null]).map((a): Board => ({
    width,
    height,
    paper: '#faf8f0',
    art: a ? { kind: 'asset', id: a.id } : null,
    logo: logos.length === 1 ? logos[0].id : '',
    mark: { x: 77, y: 5, size: 17 },
    lines: copy.map((_, i) => lineAt(i, width, height)),
  }))
  return { copy, boards }
}
