import type { Reference } from './model'

// Finished sizes named in a task, and what they mean for bleed and for a small logo file.
export type Sheet = { width: number; height: number; unit: 'in' | 'mm'; name?: string }

const inches = { in: 1, cm: 1 / 2.54, mm: 1 / 25.4, ft: 12 }
const quoted = /(?<![\d\w])"[^"]+"|“[^”]+”/g
const pair =
  /\b(\d+(?:\.\d+)?)\s*(?:"|”|in(?:ch(?:es)?)?\b|cm\b|mm\b|ft\b|px\b)?\s*[×x]\s*(\d+(?:\.\d+)?)(?:\s*("|”|in(?:ch(?:es)?)?\b|cm\b|mm\b|f(?:oo|ee)?t\b|px\b|pixels?\b))?/i
// The word after it keeps "A1 Auto Repair" and "tabloid-style" from counting as paper.
const paper = '(?=[ -]?(?:sized?|paper|sheets?|posters?|flyers?|prints?|portrait|landscape)\\b)'
const series = new RegExp(`\\bA([0-6])\\b(?:${paper}|(?=\\s*(?:[,.;:)\\n]|$)))`, 'i')
const american: [RegExp, string, number, number][] = [
  [
    /\bletter[ -]?sized?\b|\bletter (?:paper|portrait|landscape)\b|\bus letter\b/i,
    'US Letter',
    8.5,
    11,
  ],
  [/\blegal[ -]?sized?\b|\blegal paper\b/i, 'US Legal', 8.5, 14],
  [new RegExp('\\b(?:tabloid|ledger)\\b' + paper, 'i'), 'Tabloid', 11, 17],
]
const aSeries = [
  [841, 1189],
  [594, 841],
  [420, 594],
  [297, 420],
  [210, 297],
  [148, 210],
  [105, 148],
]

function readPair(task: string) {
  const size = pair.exec(task.replace(quoted, ' '))
  if (!size) return null
  const unit = (size[3] ?? '').toLowerCase()
  const sides = [Number(size[1]), Number(size[2])]
  // Without a unit, a large pair is more likely pixels.
  const pixels = unit.startsWith('p') || (!unit && Math.max(...sides) > 100)
  return sides[0] && sides[1] ? { sides, unit, pixels } : null
}

// In inches, in the order the task gives them. A bare "18x24" on a print piece means inches.
export function sheetSize(task: string): Sheet | null {
  const found = readPair(task)
  if (found && !found.pixels) {
    const key = /^f/.test(found.unit) ? 'ft' : /^[cm]m$/.test(found.unit) ? found.unit : 'in'
    const [width, height] = found.sides.map((n) => n * inches[key as keyof typeof inches])
    return { width, height, unit: /m$/.test(key) ? 'mm' : 'in' }
  }
  const words = task.replace(quoted, ' ')
  const turn = (size: Sheet): Sheet =>
    /\blandscape\b/i.test(words) ? { ...size, width: size.height, height: size.width } : size
  const a = series.exec(words)
  if (a) {
    const [width, height] = aSeries[Number(a[1])].map((mm) => mm / 25.4)
    return turn({ width, height, unit: 'mm', name: 'A' + a[1] })
  }
  for (const [pattern, name, width, height] of american)
    if (pattern.test(words)) return turn({ width, height, unit: 'in', name })
  return null
}

const round = (n: number, places: number) => String(Number(n.toFixed(places)))
const shown = (s: Sheet, extra = 0) =>
  [s.width + extra, s.height + extra]
    .map((n) => (s.unit === 'mm' ? round(n * 25.4, 0) : round(n, 3)))
    .join(' × ') +
  ' ' +
  s.unit

export function printSetup(task: string) {
  const sheet = sheetSize(task)
  const metric = sheet?.unit === 'mm'
  return [
    'Print setup',
    sheet
      ? '• Final size — ' +
        (sheet.name ? sheet.name + ', ' : '') +
        shown(sheet) +
        ', read from the task. Set the page to this size before you design.'
      : '• Final size — Not given. Ask the user for the paper size before you design. If you cannot ask, choose a standard size for this kind of piece and say which one you used.',
    '• Bleed — Run backgrounds and edge-to-edge artwork ' +
      (metric ? '3 mm' : '0.125 in (3 mm)') +
      ' past every edge' +
      (sheet ? ', so the page with bleed is ' + shown(sheet, metric ? 6 / 25.4 : 0.25) : '') +
      '. Keep words and logos at least ' +
      (metric ? '6 mm' : '0.25 in (6 mm)') +
      ' inside the final edge. If the printer gives its own numbers, use those. Leave bleed out only if the user will print it at home or in an office.',
    '• Resolution — Place images at 300 ppi at their printed size. For large pieces read from a distance, 150 ppi is enough.',
    '• File — Unless the task asks for something else, deliver a PDF at the final size with the bleed included. A screen-size image is not a print file.',
  ]
}

// Uploads are stored at 2400px at most, while width and height describe the original.
export function storedSize(r: Pick<Reference, 'width' | 'height'>) {
  const fit = Math.min(1, 2400 / Math.max(r.width, r.height))
  return { width: Math.round(r.width * fit), height: Math.round(r.height * fit), fit }
}

// A logo should stay sharp across at least a fifth of the piece's short side.
const share = 0.2
const smallest = 240

export function logoFit(r: Pick<Reference, 'width' | 'height'>, task: string, print: boolean) {
  if (!r.width || !r.height) return null
  const { width, height } = storedSize(r)
  const long = Math.max(width, height)
  let needed: number, limit: string
  if (print) {
    // Most print pieces are at least US Letter, so that stands in for a missing size.
    const sheet = sheetSize(task) ?? { width: 8.5, height: 11 }
    const edge = Math.max(sheet.width, sheet.height)
    // Bigger pieces are read from further away and need fewer pixels per inch.
    const ppi = edge <= 17 ? 300 : edge <= 36 ? 150 : (150 * 36) / edge
    needed = share * Math.min(sheet.width, sheet.height) * ppi
    limit =
      'It prints sharp up to about ' +
      round(long / ppi, 1) +
      ' in on its longest side at ' +
      Math.round(ppi) +
      ' ppi'
  } else {
    const found = readPair(task)
    needed = found?.pixels ? share * Math.min(...found.sides) : 0
    limit = 'It stays sharp up to ' + long + ' px on its longest side'
  }
  return {
    small: long < Math.max(smallest, needed),
    size: width + ' × ' + height + ' px',
    limit,
  }
}
