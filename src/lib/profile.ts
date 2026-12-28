import { learnedLength, learnedLimit, type Direction, type Learned } from './directions'
import { aspects, measuredOnly, parts, type Part, type Reference } from './model'
import { traits } from './preferences'

// Turns saved references into short lines a person can check, each with the images behind it.
// It reads what is already saved, so nothing is sent anywhere and no model is called.
export type Finding = Learned & { key: string; shared: boolean }

const shared: Record<string, [Part, string]> = {
  'serif headlines': ['Type', 'Serif headlines'],
  'oversized type': ['Type', 'Oversized type'],
  'centered composition': ['Layout', 'Centered compositions'],
  'full-bleed imagery': ['Layout', 'Images that run edge to edge'],
  'grid layouts': ['Layout', 'Grid layouts'],
  'generous whitespace': ['Layout', 'Generous empty space'],
  illustration: ['Imagery', 'Illustration'],
  photography: ['Imagery', 'Photography'],
  'dark dominant tones': ['Color', 'Dark overall tones'],
  'light dominant tones': ['Color', 'Light overall tones'],
  'restrained palettes': ['Color', 'Restrained palettes'],
  'vivid palettes': ['Color', 'Vivid palettes'],
}
const labels: Record<string, Part> = {
  Color: 'Color',
  Type: 'Type',
  Composition: 'Layout',
  Light: 'Imagery',
  Materials: 'Imagery',
  Mood: 'Mood',
  'Worth borrowing': 'Details',
}
type Aspect = (typeof aspects)[number]
const focusOf: Partial<Record<Part, Aspect>> = {
  Color: 'Color',
  Type: 'Typography',
  Layout: 'Layout',
  Imagery: 'Imagery',
  Mood: 'Imagery',
  Details: 'Imagery',
}

export function clip(text: string) {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= learnedLength
    ? line
    : line.slice(0, learnedLength - 1).replace(/\s+\S*$/, '') + '…'
}

export function findings(refs: Reference[]): Finding[] {
  const found: Finding[] = []
  const add = (part: Part, key: string, text: string, from: string[], shared = false) => {
    if (text.trim()) found.push({ part, key, text: clip(text), from: from.slice(0, 12), shared })
  }
  const common = new Map<string, string[]>()
  for (const r of refs) for (const t of traits(r)) common.set(t, [...(common.get(t) ?? []), r.id])
  for (const [trait, ids] of [...common].sort((a, b) => b[1].length - a[1].length))
    if (ids.length > 1 && shared[trait])
      add(shared[trait][0], 'shared:' + trait, shared[trait][1], ids, true)

  for (const r of refs) {
    const own = (part: Part, name: string, text: string) =>
      add(part, r.id + ':' + name, text, [r.id])
    own('Notes', 'note', r.note)
    own('Notes', 'borrow', r.purpose?.borrow ?? '')
    let labelled = false
    for (const line of r.description.split('\n')) {
      const [, label, text] = /^([A-Z][a-z ]+): (.+)$/.exec(line.trim()) ?? []
      if (!label) continue
      labelled = true
      if (labels[label]) own(labels[label], label, text)
    }
    if (!labelled && !measuredOnly(r)) own('Details', 'description', r.description)
    if (r.colors.length && !found.some((f) => f.key === r.id + ':Color'))
      own('Color', 'Color', 'A palette of ' + r.colors.slice(0, 5).join(', '))
  }
  return found.sort(
    (a, b) => parts.indexOf(a.part) - parts.indexOf(b.part) || Number(b.shared) - Number(a.shared),
  )
}

// The checked lines become the written part. Their images become the direction's references,
// limited to the aspects that were checked, with the most used images first.
export function spinUp(refs: Reference[], checked: Finding[], name = ''): Direction {
  const lines = checked.slice(0, learnedLimit)
  const used = new Map<string, { own: number; focus: Set<Aspect> }>()
  for (const { part, from, shared } of lines)
    for (const id of from) {
      const row = used.get(id) ?? { own: 0, focus: new Set() }
      row.own += shared ? 0.01 : 1
      const aspect = focusOf[part]
      if (aspect) row.focus.add(aspect)
      else refs.find((r) => r.id === id)?.purpose?.focus.forEach((a) => row.focus.add(a))
      used.set(id, row)
    }
  return {
    id: crypto.randomUUID(),
    name,
    prefer: '',
    avoid: '',
    learned: lines.map(({ part, text, from }) => ({ part, text, from })),
    picks: [...used]
      .sort((a, b) => b[1].own - a[1].own)
      .slice(0, 12)
      .map(([id, { focus }]) => ({ id, focus: aspects.filter((a) => focus.has(a)) })),
  }
}
