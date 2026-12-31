import { z } from 'zod'
import { artDirection, layout, type Layout } from './studio'

const target = z.number().int().min(0).max(24)
const operation = z.strictObject({
  layer: target,
  property: z.enum([
    'scale',
    'size',
    'dx',
    'dy',
    'x',
    'y',
    'color',
    'font',
    'tracking',
    'copy',
    'inset',
  ]),
  value: z.union([z.number().finite(), z.string().min(1).max(1500)]),
})
export const editPlan = z.array(operation).min(1).max(32)
export type Edit = z.infer<typeof operation>
export const editRequest = z.strictObject({
  prompt: z.string().trim().min(1).max(600),
  previous: z.array(z.string().max(600)).max(3),
  selected: target,
  all: z.boolean(),
  layers: z
    .array(
      z.strictObject({
        layer: target,
        text: z.string().max(1500),
        size: z.number(),
        x: z.number(),
        y: z.number(),
        font: z.string().max(30),
        color: z.string().max(7),
        tracking: z.number(),
      }),
    )
    .min(1)
    .max(25),
})
export function editContext(
  doc: Layout,
  index: number,
  selected: number,
  prompt: string,
  previous: string[],
  all: boolean,
) {
  const b = doc.boards[index]
  const layers: z.infer<typeof editRequest>['layers'] = b.lines.map(
    ({ x, y, size, font, color, tracking }, i) => ({
      layer: i + 1,
      text: doc.copy[i],
      x,
      y,
      size,
      font,
      color,
      tracking,
    }),
  )
  if (b.logo) layers.push({ layer: 0, text: 'Logo', font: '', color: '', tracking: 0, ...b.mark })
  return editRequest.parse({ prompt, selected, previous: previous.slice(-3), all, layers })
}

const tone: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  cream: '#fff6dc',
  red: '#bb3026',
  green: '#164b37',
  navy: '#142a44',
  blue: '#214cbe',
  brown: '#583a29',
  orange: '#ed5524',
}
function resolve(name: string, doc: Layout, index: number, last: number) {
  const key = name.trim().toLowerCase().replace(/^the /, '')
  if (['it', 'that', 'this', 'selected', 'selected layer', 'selection', ''].includes(key))
    return last
  if (key === 'logo' || key === 'mark') return 0
  const line = key.match(/^line (\d+)$/)
  if (line && +line[1] > 0 && +line[1] <= doc.copy.length) return +line[1]
  if (key === 'headline' || key === 'title') {
    const rows = doc.boards[index].lines
    return rows.findIndex((l) => l.size === Math.max(...rows.map((r) => r.size))) + 1
  }
  const match = key.replace(/^["“]|["”]$/g, '')
  if (!match) throw Error('Choose a layer first.')
  const hits = doc.copy.flatMap((text, n) => {
    const value = text.toLowerCase()
    if (key === 'offer' || key === 'discount') return /\d%|[$£€]\d/.test(value) ? [n + 1] : []
    if (key === 'date')
      return /\b(?:20\d\d|jan(?:uary)?|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(
        value,
      )
        ? [n + 1]
        : []
    return value.includes(match) ? [n + 1] : []
  })
  if (hits.length !== 1) throw Error('Use a line number or select the layer you mean.')
  return hits[0]
}

export function interpret(prompt: string, doc: Layout, index: number, selected: number): Edit[] {
  const edits: Edit[] = []
  let last = selected
  const replace = prompt
    .trim()
    .match(/^(?:change|replace|set) (.+?) (?:to|with) ["“]([^"”]+)["”][.!]?$/i)
  if (replace) {
    const layer = resolve(replace[1], doc, index, last)
    const text = doc.copy[layer - 1]
    const part = replace[1].match(/^["“](.+)["”]$/)?.[1]
    if (part && (!text?.includes(part) || text.split(part).length !== 2))
      throw Error('Quote the exact words to replace once.')
    return [
      { layer, property: 'copy', value: part ? text.replace(part, () => replace[2]) : replace[2] },
    ]
  }
  for (const clause of prompt
    .trim()
    .split(/\s*(?:,|;|\n)\s*(?:and\s+)?|\s+(?:and then|then|and)\s+/i)) {
    const s = clause
      .trim()
      .replace(/[.!]$/, '')
      .replace(
        /^(?:please )?(?:make|move|nudge|shift|set|give|use|change|put|increase|decrease) /i,
        '',
      )
      .trim()
    const add = (name: string, property: Edit['property'], value: Edit['value']) => {
      last = resolve(name, doc, index, last)
      edits.push({ layer: last, property, value })
    }
    const relative = s
      .replace(/^(?:a little |slightly )/i, '')
      .match(/^(?:(.+?) )?(?:a little |slightly )?(higher|lower)$/i)
    if (relative) {
      add(relative[1] ?? '', 'dy', relative[2].toLowerCase() === 'higher' ? -2 : 2)
      continue
    }
    let m = s.match(
      /^(?:(.+?) )?(?:(a little|slightly|\d+(?:\.\d+)?%) )?(bigger|larger|smaller|tinier)(?: by (\d+(?:\.\d+)?)%)?$/i,
    )
    if (m) {
      let name = m[1] ?? '',
        amount = m[2]
      const pct = name.match(/^(.+?) (\d+(?:\.\d+)?%|a little|slightly)$/i)
      if (/^the$/i.test(name) && amount?.endsWith('%')) {
        name = amount
        amount = ''
      } else if (pct && !amount && !/^the$/i.test(pct[1])) {
        name = pct[1]
        amount = pct[2]
      }
      const n = m[4] ? Number(m[4]) : amount ? parseFloat(amount) || 5 : 15
      add(name, 'scale', 1 + (/smaller|tinier/i.test(m[3]) ? -n : n) / 100)
      continue
    }
    m = s.match(
      /^(?:(.+?) )?(up|down|left|right)(?: (?:by )?(\d+(?:\.\d+)?)%| (?:a bit|a little|slightly))?$/i,
    )
    if (m) {
      const n = Number(m[3] ?? (s.endsWith(m[2]) ? 4 : 2))
      add(m[1] ?? '', /left|right/i.test(m[2]) ? 'dx' : 'dy', /up|left/i.test(m[2]) ? -n : n)
      continue
    }
    m = s.match(
      /^(.+?) (?:to |in )?(#[a-f0-9]{6}|white|black|green|red|orange|brown|cream|blue|navy)$/i,
    )
    if (m) {
      add(m[1], 'color', tone[m[2].toLowerCase()] ?? m[2])
      continue
    }
    m = s.match(
      /^(.+?) (?:in |to )?(Georgia|Bricolage(?: Poster)?|Impact|Arial|monospace|system-ui)$/i,
    )
    if (m) {
      add(
        m[1],
        'font',
        artDirection.shape.headline.options.find((f) =>
          f.toLowerCase().startsWith(m![2].toLowerCase()),
        )!,
      )
      continue
    }
    m = s.match(/^(.+?) (?:to )?(\d+(?:\.\d+)?)\s*px$/i)
    if (m) {
      add(m[1], 'size', +m[2])
      continue
    }
    if (/^(?:the )?logo (?:more|some) (?:space|breathing room)$/i.test(s)) {
      add('logo', 'inset', 8)
      continue
    }
    throw Error('Try “Make line 1 bigger” or “Move it up 5%”. For a broader request, try AI.')
  }
  return edits
}

export function editLayout(doc: Layout, index: number, all: boolean, raw: unknown) {
  const result = editPlan.safeParse(raw)
  if (!result.success)
    throw Error(
      'I couldn’t turn that into a safe layer edit. Try a line number and a specific change.',
    )
  const next = structuredClone(doc)
  for (const { layer, property, value } of result.data) {
    if (layer > doc.copy.length) throw Error('That line doesn’t exist.')
    if (property === 'copy') {
      if (!layer || typeof value !== 'string' || /[\r\n]/.test(value))
        throw Error('Choose a single line of text.')
      next.copy[layer - 1] = value
      continue
    }
    for (const b of all ? next.boards : [next.boards[index]]) {
      const line = b.lines[layer - 1]
      if (!layer && !b.logo)
        throw Error(
          'This poster has no separate logo. A logo inside the background can’t move independently.',
        )
      const item = layer ? line : b.mark
      if (property === 'font' || property === 'color' || property === 'tracking') {
        if (!line) throw Error('Choose a text layer for typography edits.')
        Object.assign(line, { [property]: value })
        continue
      }
      if (typeof value !== 'number') throw Error('Use a number for position and size.')
      if (property === 'inset') {
        if (layer || value < 0 || value > 25) throw Error('Choose a logo margin between 0 and 25%.')
        item.x = Math.max(value, Math.min(100 - item.size - value, item.x))
        item.y = Math.max(value, Math.min(100 - value, item.y))
      } else if (property === 'scale') {
        if (value < 0.1 || value > 4) throw Error('Try a smaller size change.')
        item.size = Math.round(item.size * value * 100) / 100
      } else if (property === 'dx') item.x += value
      else if (property === 'dy') item.y += value
      else item[property] = value
      if (
        item.y < 0 ||
        item.y > 100 ||
        ((!line || line.inlineGap === undefined) && (item.x < 0 || item.x > 100))
      )
        throw Error('That would move a layer off the canvas. Try a smaller move.')
    }
  }
  const checked = layout.safeParse(next)
  if (!checked.success) throw Error('Use a supported font, six-digit hex color or valid size.')
  if (JSON.stringify(checked.data) === JSON.stringify(layout.parse(doc)))
    throw Error('That edit would leave the design unchanged.')
  return checked.data
}
