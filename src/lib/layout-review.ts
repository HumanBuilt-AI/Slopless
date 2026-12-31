import type { Board } from './studio'
export type Box = { index: number; x: number; y: number; r: number; bottom: number }
export function luminance(r: number, g: number, b: number) {
  const v = [r, g, b].map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722
}
// Require readable ink across most of each line, not just on an average background.
export function readable(color: string, samples: number[], threshold: number) {
  if (!samples.length) return false
  const n = parseInt(color.slice(1), 16)
  const ink = luminance(n >> 16, (n >> 8) & 255, n & 255)
  let weak = 0
  for (const v of samples)
    if ((Math.max(v, ink) + 0.05) / (Math.min(v, ink) + 0.05) < threshold) weak++
  return weak <= samples.length * 0.1
}
const overlaps = (a: Box, b: Box) => a.x < b.r && a.r > b.x && a.y < b.bottom && a.bottom > b.y
export function inspect(b: Board, boxes: Box[], samples: Map<number, number[]>) {
  const issues: string[] = []
  const next = structuredClone(b)
  const label = (i: number) => (i < 0 ? 'Logo' : 'Line ' + (i + 1))
  const { width: w, height: h } = b
  const inline = b.lines.some((l) => l.inlineGap !== undefined)
  const placed = boxes.filter((a) => a.index === -1)
  for (const a of boxes) {
    const i = a.index,
      l = next.lines[i]
    const outside = a.x < 0 || a.y < 0 || a.r > w || a.bottom > h
    if (outside) issues.push(label(i) + ' extends past the canvas.')
    if (i < 0) continue
    const hit = placed.find((z) => overlaps(a, z))
    if (hit) issues.push(label(i) + ' overlaps ' + label(hit.index).toLowerCase() + '.')
    if (!inline) {
      if (a.r - a.x > w * 0.94) l.size = Math.max(1, Math.floor((l.size * w * 0.88) / (a.r - a.x)))
      if (outside) {
        l.x += (100 * (a.x < 0 ? 0.04 * w - a.x : a.r > w ? 0.96 * w - a.r : 0)) / w
        l.y += (100 * (a.y < 0 ? 0.04 * h - a.y : a.bottom > h ? 0.96 * h - a.bottom : 0)) / h
      } else if (hit) {
        const gap = 0.016 * h
        // Keep copy in reading order. Prefer the later line below the
        // earlier one, otherwise try moving the earlier line up.
        function move(box: Box, dy: number) {
          const moved = { ...box, y: box.y + dy, bottom: box.bottom + dy }
          if (moved.y < 0.02 * h || moved.bottom > 0.98 * h) return false
          if (
            boxes.some(
              (z) =>
                z !== box &&
                (overlaps(moved, z) ||
                  (z.index >= 0 &&
                    z.x < box.r &&
                    z.r > box.x &&
                    (z.index < box.index ? z.bottom > moved.y : z.y < moved.bottom))),
            )
          )
            return false
          next.lines[box.index].y += (100 * dy) / h
          return true
        }
        if (!move(a, hit.bottom + gap - a.y)) {
          if (hit.index < 0) move(a, hit.y - gap - a.bottom)
          else move(hit, a.y - gap - hit.bottom)
        }
      }
      l.x = Math.max(-200, Math.min(300, l.x))
      l.y = Math.max(-200, Math.min(300, l.y))
    }
    placed.push(a)
    const pixels = samples.get(i)
    if (pixels?.length) {
      const threshold = l.size < Math.min(w, h) * 0.045 ? 4.5 : 3
      if (!readable(l.color, pixels, threshold)) {
        issues.push(label(i) + ' has low contrast.')
        l.color =
          [
            ...new Set(b.lines.map((row) => row.color)),
            '#171714',
            '#fffdf6',
            '#000000',
            '#ffffff',
          ].find((c) => readable(c, pixels, threshold)) ?? l.color
      }
    }
  }
  return { issues, next }
}
export function improves(before: string[], after: string[]) {
  return after.length < before.length && after.every((issue) => before.includes(issue))
}
