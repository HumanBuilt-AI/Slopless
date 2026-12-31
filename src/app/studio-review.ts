import type { Board } from '@/lib/studio'
import { improves, inspect, luminance } from '@/lib/layout-review'
import { artKey, paint, textLayers, type Pictures } from './studio-render'

export function review(b: Board, copy: string[], images: Pictures) {
  const key = artKey(b)
  if ((key && !images.has(key)) || (b.logo && !images.has(b.logo))) return
  const scale = Math.min(1, 720 / Math.max(b.width, b.height))
  const width = Math.max(1, Math.round(b.width * scale)),
    height = Math.max(1, Math.round(b.height * scale))
  const bg = document.createElement('canvas')
  const mask = document.createElement('canvas')
  mask.width = width
  mask.height = height
  const ctx = mask.getContext('2d', { willReadFrequently: true })!
  ctx.scale(width / b.width, height / b.height)
  function check(board: Board) {
    const background = paint(bg, { ...board, width, height, lines: [], logo: '' }, [], images)
    if (background.warning) throw Error('Background unavailable')
    const rgba = bg.getContext('2d')!.getImageData(0, 0, width, height).data
    const samples = new Map<number, number[]>()
    const boxes = textLayers(ctx, board, copy, (i, t, x, y) => {
      // Reuse the export renderer’s glyph positions, including tracking and inline runs.
      ctx.clearRect(0, 0, board.width, board.height)
      ctx.fillText(t, x, y)
      const ink = ctx.getImageData(0, 0, width, height).data
      const values: number[] = []
      for (let j = 3; j < ink.length; j += 4)
        if (ink[j] >= 96) values.push(luminance(rgba[j - 3], rgba[j - 2], rgba[j - 1]))
      samples.set(i, values)
    })
    const logo = images.get(board.logo)
    if (logo) {
      const x = (board.mark.x * board.width) / 100,
        y = (board.mark.y * board.height) / 100,
        w = (board.mark.size * board.width) / 100
      boxes.push({
        index: -1,
        x,
        y,
        r: x + w,
        bottom: y + (w * logo.naturalHeight) / logo.naturalWidth,
      })
    }
    return inspect(board, boxes, samples)
  }
  const original = check(b)
  let best = b,
    remaining = original.issues
  function tryBoard(candidate: Board) {
    const result = check(candidate)
    if (improves(remaining, result.issues)) {
      best = candidate
      remaining = result.issues
    }
  }
  if (remaining.length) {
    tryBoard(original.next)
    if (remaining.some((i) => i.includes('contrast')) && b.art) {
      const visible = best.lines.filter((_, i) => copy[i])
      const edge = visible.every((l) => l.y < 45)
        ? 'top'
        : visible.every((l) => l.y > 55)
          ? 'bottom'
          : undefined
      if (edge) {
        for (const shade of [45, 70, 90]) {
          if (shade <= (best.shade ?? 0)) continue
          tryBoard({
            ...best,
            shade,
            shadeEdge: edge,
            lines: best.lines.map((l) => ({ ...l, color: '#fffdf6' })),
          })
          if (!remaining.length) break
        }
      }
    }
  }
  return {
    original: b,
    issues: original.issues,
    remaining,
    proposal: best === b ? undefined : best,
  }
}
