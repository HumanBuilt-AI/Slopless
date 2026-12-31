import type { Board } from '@/lib/studio'
import type { Session } from '@/lib/creative-history'
import { api, request } from './client'

export const artKey = (b: Board) =>
  b.art?.kind === 'history' ? 'session:' + b.art.id + ':' + b.art.attempt : b.art?.id
export async function historyImage(project: string, id: string, attempt: number) {
  const s: Session = await api({ action: 'open', id }, '?history')
  if (
    !project ||
    s.project !== project ||
    !s.events.some((e) => e.kind === 'image' && e.attempt === attempt)
  )
    throw Error('Artwork is no longer in this project.')
  return (await request('?history', { action: 'image', id, attempt })).blob()
}
export async function decode(blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    const im = new Image()
    im.src = url
    await im.decode()
    return im
  } finally {
    URL.revokeObjectURL(url)
  }
}
export type Pictures = Map<string, HTMLImageElement>
export function paint(canvas: HTMLCanvasElement, b: Board, copy: string[], images: Pictures) {
  const { width: w, height: h } = b
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!,
    problems: string[] = []
  ctx.fillStyle = b.paper
  ctx.fillRect(0, 0, w, h)
  const bg = images.get(artKey(b) ?? '')
  if (bg) {
    const s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight),
      a = s * bg.naturalWidth,
      d = s * bg.naturalHeight
    ctx.drawImage(bg, (w - a) / 2, (h - d) / 2, a, d)
    if (b.shade) {
      const shade =
        b.shadeEdge === 'bottom'
          ? ctx.createLinearGradient(0, h, 0, h * 0.45)
          : ctx.createLinearGradient(0, 0, 0, h * 0.55)
      shade.addColorStop(0, 'rgba(0,0,0,' + b.shade / 100 + ')')
      shade.addColorStop(0.53, 'rgba(0,0,0,' + b.shade / 125 + ')')
      shade.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, w, h)
    }
  } else if (b.art) problems.push('Background unavailable')
  const boxes = textLayers(ctx, b, copy)
  const logo = images.get(b.logo)
  if (logo) {
    const x = (b.mark.x * w) / 100,
      y = (b.mark.y * h) / 100,
      a = (b.mark.size * w) / 100,
      d = (a * logo.naturalHeight) / logo.naturalWidth
    ctx.drawImage(logo, x, y, a, d)
    boxes.push({ x, y, r: x + a, bottom: y + d, index: -1 })
  } else if (b.logo) problems.push('Logo unavailable')
  for (const [k, a] of boxes.entries()) {
    if (a.x < 0 || a.y < 0 || a.r > w || a.bottom > h) problems.push('Content outside canvas')
    if (boxes.slice(0, k).some((z) => a.x < z.r && a.r > z.x && a.y < z.bottom && a.bottom > z.y))
      problems.push('Check overlap')
  }
  return { boxes, warning: [...new Set(problems)].join(' · ') }
}

export function textLayers(
  ctx: CanvasRenderingContext2D,
  b: Board,
  copy: string[],
  visit?: (index: number, text: string, x: number, y: number) => void,
) {
  const { width: w, height: h } = b
  const boxes: { x: number; y: number; r: number; bottom: number; index: number }[] = []
  let nextX = 0
  let previousSize = 0
  b.lines.forEach((l, k) => {
    const inline = k > 0 && l.inlineGap !== undefined
    const x = (l.x * w) / 100 + (inline ? nextX + previousSize * (l.inlineGap ?? 0) : 0),
      y = (l.y * h) / 100,
      t = copy[k]
    if (!t) {
      if (!inline) {
        nextX = x
        previousSize = 0
      }
      return
    }
    ctx.font =
      l.font === 'Bricolage Poster'
        ? l.size + 'px "Bricolage Poster"'
        : '800 ' + l.size + 'px ' + l.font
    ctx.letterSpacing = l.tracking + 'px'
    ctx.fillStyle = l.color
    if (visit) visit(k, t, x, y)
    else ctx.fillText(t, x, y)
    const m = ctx.measureText(t)
    nextX = x + ctx.measureText(t + ' ').width
    previousSize = l.size
    boxes.push({
      x: x - m.actualBoundingBoxLeft,
      y: y - m.actualBoundingBoxAscent,
      r: x + m.actualBoundingBoxRight,
      bottom: y + m.actualBoundingBoxDescent,
      index: k,
    })
  })
  return boxes
}
