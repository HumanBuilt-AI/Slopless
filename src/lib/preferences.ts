import type { Reference } from './model'
import palettes from './example-colors.json'

const patterns: [string, RegExp][] = [
  ['serif headlines', /\bserif\b/],
  [
    'oversized type',
    /\b(oversized|large|bold|big|huge) (\w+ )?(type|typography|headlines?|titles?|lettering)\b/,
  ],
  ['centered composition', /\bcent(er|re)(ed|d)?\b/],
  [
    'full-bleed imagery',
    /\b(full[- ]bleed|edge.to.edge|fills the viewport|full.width (photo|image))/,
  ],
  ['illustration', /\b(illustrations?|hand.drawn|drawing)\b/],
  ['photography', /\b(photo(graphs?|y|ic)?|landscape photography)\b/],
  ['grid layouts', /\b(grids?|columns?)\b/],
  ['generous whitespace', /\b(spacious|white ?space|negative space|airy)\b/],
]
export function traits(r: Reference) {
  const text = [...r.tags, r.description]
    .join(' ')
    .toLowerCase()
    .replace(/sans[- ]serif/g, 'sans')
  const found = patterns.filter(([, test]) => test.test(text)).map(([name]) => name)
  const palette = r.colors.length ? r.colors : (palettes[r.example as keyof typeof palettes] ?? [])
  const rgb = palette
    .filter((c) => /^#[\da-f]{6}$/i.test(c))
    .map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))
  if (rgb.length) {
    const [red, green, blue] = rgb[0]
    const tone = 0.299 * red + 0.587 * green + 0.114 * blue
    const spread = rgb.reduce((sum, c) => sum + Math.max(...c) - Math.min(...c), 0) / rgb.length
    if (tone < 78) found.push('dark dominant tones')
    if (tone > 183) found.push('light dominant tones')
    if (spread < 48) found.push('restrained palettes')
    if (spread > 95) found.push('vivid palettes')
  }
  return found
}

// One vote per star per trait. Never promote free-form text into brief instructions.
export function preferences(refs: Reference[]) {
  const stars = refs.filter((r) => r.starred)
  const counts = new Map<string, number>()
  const tags = new Set<string>()
  for (const r of stars) {
    for (const t of traits(r)) counts.set(t, (counts.get(t) ?? 0) + 1)
    for (const tag of r.tags) tags.add(tag.toLowerCase())
  }
  const recurring = [...counts]
    .filter(([, n]) => n >= 2 && n > stars.length / 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
  return {
    summary: recurring.map(([label]) => label).join(', '),
    score(r: Reference) {
      const features = traits(r)
      return (
        r.tags.filter((tag) => tags.has(tag.toLowerCase())).length +
        recurring.reduce(
          (sum, [label, n]) => sum + (features.includes(label) ? (2 * n) / stars.length : 0),
          0,
        )
      )
    },
  }
}
