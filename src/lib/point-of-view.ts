import palettes from './example-colors.json'
import { optionsFor, type Direction, type Settings } from './directions'
import { gutPreferences } from './gut-check'
import type { Library, Reference } from './model'
import { traits } from './preferences'

// Everything on the page comes from what a person saved, wrote or picked. No model is called,
// so the same library always gives the same film and poster.

const near = 7,
  shotLimit = 7

// "I love unexpected compositions, confident use of negative space" → two short titles.
const leadIn =
  /^(?:(?:and|or|but|also|please|always|think|avoid|never|don['’]t|do not|no|use|using|favou?r|prefer|keep|i|we|really|like|love|enjoy|want|appreciate|gravitate|toward|towards|to|see|with|for|of|a|an|the|my|our|some|any|more|lots of|plenty of)\s+)+/i
export function phrases(text: string, limit = 12) {
  const found: string[] = []
  for (const sentence of text.split(/[.!?;:\n]+/)) {
    for (const part of sentence.split(/,|\s(?:and|or|but|while|because|that|which)\s|\s[-–—]\s/i)) {
      let phrase = part.replace(/["“”()]/g, '').trim()
      // "Motion should feel fluid" says it better as "fluid".
      phrase = phrase.replace(/^.*\b(?:should|must) (?:feel|be|look)\s+/i, '').replace(leadIn, '')
      const words = phrase.split(/\s+/).length
      if (phrase.length < 5 || phrase.length > 32 || words > 5) continue
      if (/\b(it|is|are|its|their|them|this|they|every|everything)\b/i.test(phrase)) continue
      if (!found.some((f) => f.toLowerCase() === phrase.toLowerCase())) found.push(phrase)
    }
  }
  return found.slice(0, limit)
}

// A short order in the person's own words, such as "Don't play it safe", makes the headline.
export function headline(direction: Direction) {
  const lines = (
    direction.avoid +
    '\n' +
    direction.prefer +
    '\n' +
    (direction.decisions ?? []).join('\n')
  )
    .split(/[.!?;\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length <= 28 && line.split(/\s+/).length <= 5)
  return (
    lines
      .filter((line) => /^(don['’]t|do not|never|always|make|keep|be|let|stay)\s/i.test(line))
      .pop() ??
    phrases(direction.prefer).find((p) => p.includes(' ') && p.length < 26) ??
    'Less slop'
  ).replace(/'/g, '’')
}

export function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}
const linear = (c: number) =>
  c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(linear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const black = '#070706',
  white = '#fffdf8'
export const inkOn = (hex: string) => (luminance(hex) > 0.19 ? black : white)
const chroma = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex))
function hue(hex: string) {
  const [r, g, b] = rgb(hex),
    top = Math.max(r, g, b),
    d = top - Math.min(r, g, b)
  if (!d) return 0
  const h = top === r ? ((g - b) / d) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}
const apart = (a: string, b: string) =>
  Math.min(Math.abs(hue(a) - hue(b)), 360 - Math.abs(hue(a) - hue(b)))

export function colorsOf(r: Reference): string[] {
  const own = r.colors.length ? r.colors : (palettes[r.example as keyof typeof palettes] ?? [])
  return own.filter((c) => /^#[\da-f]{6}$/i.test(c))
}
const meanLight = (r: Reference) => {
  const c = colorsOf(r)
  return c.length ? luminance(c[0]) : 0.5
}
const loudness = (r: Reference) => Math.max(0, ...colorsOf(r).map(chroma))

// The loudest color that keeps coming back, then a second one that stands apart from it.
export function palette(refs: Reference[]) {
  const loud = refs.flatMap((r) => [...new Set(colorsOf(r))].filter((c) => chroma(c) > 110))
  const score = (c: string) => chroma(c) / 255 + loud.filter((o) => apart(c, o) < 18).length / near
  const ranked = [...new Set(loud)].sort((a, b) => score(b) - score(a) || a.localeCompare(b))
  const main = ranked[0] ?? '#ed5a0e'
  const second = ranked.find((c) => apart(c, main) > 32) ?? (ranked.length ? white : '#a9d3c1')
  const calm = refs.flatMap(colorsOf).filter((c) => chroma(c) < 45 && luminance(c) > 0.6)
  return { main, second, calm: calm[0] ?? '#f1e8d9' }
}

// Chosen picks lead, then stars, then one from each project in turn so no folder takes over.
export function cast(library: Library, direction: Direction, limit = 10) {
  const all = optionsFor(library)
  const picks = direction.picks.flatMap((p) => all.find((r) => r.id === p.id) ?? [])
  const chosen = new Set(picks)
  for (const r of library.references) if (r.starred) chosen.add(r)
  const byProject = library.projects.map((p) => library.references.filter((r) => r.project === p))
  const longest = Math.max(0, ...byProject.map((list) => list.length))
  for (let i = 0; i < longest && chosen.size < limit; i++)
    for (const list of byProject) if (list[i]) chosen.add(list[i])
  return [...chosen].slice(0, limit)
}

// Put a phrase on the picture that shows it best. The rest go in order.
function pair(titles: string[], refs: Reference[]) {
  const left = [...refs]
  const best = (score: (r: Reference) => number) =>
    left.reduce((a, b) => (score(b) > score(a) ? b : a), left[0])
  return titles.slice(0, Math.min(shotLimit, refs.length)).map((title) => {
    const t = title.toLowerCase()
    const words = t.split(/\s+/).filter((w) => w.length > 4)
    const said = (r: Reference) => {
      const text = [r.title, r.note, r.description, ...r.tags].join(' ').toLowerCase()
      return words.filter((w) => text.includes(w.slice(0, 7))).length
    }
    const ref = /colou?r|palette|vivid|bright/.test(t)
      ? best(loudness)
      : /space|minimal|airy|restrain|quiet|simple/.test(t)
        ? best((r) => meanLight(r) - loudness(r) / 255)
        : /cinema|dark|moody|dramatic/.test(t)
          ? best((r) => -meanLight(r))
          : best(said)
    left.splice(left.indexOf(ref), 1)
    return { title, ref }
  })
}

export function twoLines(text: string) {
  const words = text.split(/\s+/)
  let cut = 0,
    best = text.length
  for (let i = 1; i < words.length; i++) {
    const longest = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length)
    if (longest < best) [cut, best] = [i, longest]
  }
  return cut ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [text]
}
// The poster gives each line the full width, so short words come out huge.
export function posterLines(text: string) {
  const words = text.split(/\s+/)
  if (words.length < 3) return words
  const last = words.pop()!
  const first = words.shift()!
  return [first, words.join(' '), last]
}

export type Look = {
  dark: boolean
  soft: boolean
  round: boolean
  serif: boolean
  calm: boolean
  quiet: boolean
  roomy: boolean
}
// Gut Check decides how the poster is drawn. Anything undecided keeps the house style.
export function look(favor: string[]): Look {
  const has = (text: string) => favor.some((f) => f.toLowerCase().includes(text))
  return {
    dark: has('dark backgrounds'),
    soft: has('soft gradient'),
    round: has('rounded'),
    serif: has('serif') && !has('sans-serif'),
    calm: has('restrained'),
    quiet: has('understated'),
    roomy: has('generous spacing'),
  }
}

// Where the written direction and Gut Check pull in different directions.
const clashes: [string, 'prefer' | 'avoid', RegExp, string][] = [
  ['rounded panels', 'avoid', /round/, 'rounded corners'],
  ['square corners', 'prefer', /round(ed)? (corner|panel|shape)/, 'rounded corners'],
  ['soft gradient backgrounds', 'avoid', /gradient/, 'gradients'],
  ['flat backgrounds', 'prefer', /gradient/, 'gradients'],
  ['compact layouts', 'prefer', /(negative|white) ?space|spacious|airy/, 'open space'],
  ['generous spacing', 'avoid', /(too much|excess\w*) (white ?)?spac/, 'empty space'],
  ['saturated palettes', 'avoid', /saturated|vivid|bright colou?r|neon/, 'bright color'],
  ['restrained palettes', 'prefer', /saturated|vivid|bright colou?r|bold colou?r/, 'bright color'],
  [
    'dark backgrounds',
    'avoid',
    /dark (mode|theme|background)|black background/,
    'dark backgrounds',
  ],
  ['light backgrounds', 'avoid', /(light|white) (mode|theme|background)/, 'light backgrounds'],
  ['oversized headings', 'avoid', /(oversized|huge|giant) (type|head|title)/, 'oversized type'],
  ['understated headings', 'prefer', /(oversized|huge|giant|bold) (type|head|title)/, 'big type'],
]
export function disagreements(direction: Direction, favor: string[]) {
  return clashes.flatMap(([trait, side, test, about]) => {
    const picked = favor.find((f) => f.toLowerCase() === trait)
    return picked && test.test(direction[side].toLowerCase())
      ? [{ picked: picked.toLowerCase(), wrote: side, about, test }]
      : []
  })
}

const distance = (a: string, b: string) => Math.hypot(...rgb(a).map((c, i) => c - rgb(b)[i]))
export type Room = { title: string; color: string; refs: Reference[] }
// The walk hangs the pictures in pairs. Each room takes a color from its own pictures,
// and prefers one that looks different from the room before it.
export function walk(refs: Reference[], titles: string[]): Room[] {
  const rooms: Room[] = []
  let before = black
  for (let i = 0; i < refs.length && rooms.length < 5; i += 2) {
    const pair = refs.slice(i, i + 2)
    const colors = pair.flatMap((r) => colorsOf(r).slice(0, 3))
    const color = colors.reduce(
      (a, b) => (distance(b, before) + chroma(b) > distance(a, before) + chroma(a) ? b : a),
      colors[0] ?? '#2a1410',
    )
    rooms.push({ title: titles[rooms.length] ?? '', color, refs: pair })
    before = color
  }
  return rooms
}

export function pointOfView(library: Library, settings: Settings, direction: Direction) {
  // Gut Check teaches the default direction only.
  const learns = direction.id === settings.defaultId
  const gut = learns ? gutPreferences(settings.gutCheck) : null
  const refs = cast(library, direction)
  const written = phrases(direction.prefer)
  // Spread the titles across the whole text instead of taking the first few.
  const count = Math.min(shotLimit, refs.length)
  const spread =
    written.length > count
      ? Array.from({ length: count }, (_, i) => written[Math.floor((i * written.length) / count)])
      : written
  // Without written preferences the pictures play on their own.
  const titles = spread.length ? spread : refs.map((_, i) => gut?.favor[i] ?? '')
  const shots = pair(titles, refs)
  // Lines the film left out come first in the walk, so it adds something new.
  const unused = written.filter((p) => !shots.some((s) => s.title === p))
  const clashing = disagreements(direction, gut?.favor ?? [])
  const total = library.references.length
  const tally = new Map<string, Reference[]>()
  for (const r of library.references)
    for (const t of traits(r)) tally.set(t, [...(tally.get(t) ?? []), r])
  const saves = [...tally]
    .filter(([, list]) => list.length >= 3 && list.length >= total / 8)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([label, list]) => ({ label, count: list.length }))
  return {
    headline: headline(direction),
    refs,
    shots,
    rooms: walk(refs, [...unused, ...shots.map((s) => s.title)]),
    never: phrases(direction.avoid, 24)
      .filter((p) => !headline(direction).toLowerCase().includes(p.toLowerCase()))
      // The poster follows Gut Check, so the film shouldn't cross out what it just picked.
      .filter((p) => !clashing.some((c) => c.wrote === 'avoid' && c.test.test(p.toLowerCase())))
      .slice(0, 4),
    palette: palette(refs),
    look: look(gut?.favor ?? []),
    gut,
    learns,
    clashes: clashing,
    saves,
    total,
    ready: refs.length >= 3,
  }
}
export type View = ReturnType<typeof pointOfView>

const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
// How well type reads across a picture, judged by the worst of its two main colors.
const reads = (r: Reference, type: string) =>
  Math.min(
    9,
    ...colorsOf(r)
      .slice(0, 2)
      .map((c) => contrast(c, type)),
  )
export function posterColors(pov: Pick<View, 'palette' | 'look' | 'refs'>) {
  const { main, second, calm } = pov.palette
  const { dark } = pov.look
  if (dark)
    return { ground: black, type: luminance(main) > 0.19 ? main : white, glow: main, panel: main }
  const ground = pov.look.calm ? calm : main
  // Black and white can both suit a mid-tone ground. Take the one that also suits the pictures.
  const votes = (ink: string) => pov.refs.filter((r) => reads(r, ink) > 3).length
  const inks = [inkOn(ground), inkOn(ground) === black ? white : black]
  const type = contrast(inks[1], ground) >= 3 && votes(inks[1]) > votes(inks[0]) ? inks[1] : inks[0]
  // The headline crosses the panel too.
  const panel =
    [pov.look.calm ? main : calm, second, main].find(
      (c) => c !== ground && contrast(c, type) >= 3,
    ) ?? (type === black ? white : black)
  return { ground, type, glow: second, panel }
}
// The first two pictures sit behind the headline, so they have to let it read.
export function posterCast(refs: Reference[], type: string) {
  const clear = refs.filter((r) => reads(r, type) > 3)
  const behind = (
    clear.length > 1 ? clear : [...refs].sort((a, b) => reads(b, type) - reads(a, type))
  ).slice(0, 2)
  return [...behind, ...refs.filter((r) => !behind.includes(r))]
}
