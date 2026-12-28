import { z } from 'zod'
import { axes, deck, type Card } from './gut-deck'
import { axisKeys, axisSchema, pairKey, pairSchema, usabilityAxes, type Axis } from './gut-pairs'
import { photoById } from './gut-photos'

// Legacy rounds store one reaction per design in stable ID order.
export const gutDraftKey = (user: string) => 'slopless-gut-v3-' + user
export const designIds = Array.from({ length: 12 }, (_, index) => index + 1)
const vote = z.number().int().min(0).max(2)
const legacy = z.strictObject({
  version: z.literal(1),
  votes: z.array(vote).length(designIds.length),
  enabled: z.boolean(),
})
const cardId = z.number().int().min(1).max(deck.length)
const answer = z.strictObject({ id: cardId, vote, other: cardId.optional() })
const contrasts = z.strictObject({
  version: z.literal(2),
  enabled: z.boolean(),
  answers: z
    .array(answer)
    .length(30)
    .refine((answers) => {
      const ids = new Set<number>()
      for (const { id, other } of answers) {
        ids.add(id)
        if (other !== undefined) {
          if (deck[id - 1]?.partner !== other) return false
          ids.add(other)
        }
      }
      // Six side-by-side choices and twelve matched sets of individual ratings.
      return (
        answers.filter((a) => a.other !== undefined).length === 6 &&
        ids.size === 36 &&
        answers.every((a) => ids.has(deck[a.id - 1]?.partner))
      )
    }, 'Complete each matched comparison once.'),
})
// An endless Gut Check keeps a running tally per trait instead of a fixed list of answers.
const tally = z.number().int().min(0).max(1000)
const running = z.strictObject({
  version: z.literal(3),
  enabled: z.boolean(),
  count: z.number().int().min(0).max(10_000_000),
  scores: z.partialRecord(axisSchema, z.tuple([tally, tally])),
})
export const gutCheckSchema = z.discriminatedUnion('version', [legacy, contrasts, running])
export type GutResult = z.infer<typeof gutCheckSchema>
export type GutRunning = z.infer<typeof running>
// A design that won its comparison. A drawn one is redrawn from these few settings and a real one is
// found by its ID, so no image is stored. A real image has several traits, so `axis` says which won.
const side = z.union([z.literal(0), z.literal(1)])
const drawn = z.strictObject({ pair: pairSchema, side })
const photo = z.strictObject({ photo: z.string().max(80), axis: axisSchema, side })
const example = z.union([drawn, photo])
export type GutExample = z.infer<typeof example>
export const examplesPerTrait = 5
export const gutEvidenceSchema = z.array(example).max(axisKeys.length * 2 * examplesPerTrait)
const undoable = { undo: z.boolean().optional() }
const change = z.number().int().min(-1000).max(1000)
export const gutChangesSchema = z.strictObject({
  count: z.number().int().min(-1000).max(1000),
  scores: z.partialRecord(axisSchema, z.tuple([change, change])),
  // Undoing a saved rating takes its design back out.
  examples: z
    .array(z.union([drawn.extend(undoable), photo.extend(undoable)]))
    .max(100)
    .optional(),
})
export type GutChanges = z.infer<typeof gutChangesSchema>

// Hand-labelled visual differences in the twelve bundled samples. Compare each
// design only with alternatives for the same subject (portfolio, plans, settings).
const features: [string, number[]][] = [
  ['Rounded panels', [1, 2, 3, 7, 8, 9]],
  ['Thin dividers on solid backgrounds', [4, 5, 6, 10, 11, 12]],
  ['Soft gradient backgrounds', [3, 9]],
  ['Bright green control accents', [6, 8, 11, 12]],
  ['One featured image', [1, 4]],
  ['Side-by-side image galleries', [7, 10]],
  ['A highlighted comparison column', [8, 11]],
]

type Preferences = { favor: string[]; avoid: string[]; usability?: string[] }

function contrastScores(answers: z.infer<typeof answer>[]) {
  const byId = new Map(answers.map((a) => [a.id, a]))
  const scores = new Map<string, { first: Card; second: Card; score: number }>()
  // Visit each pair once, in stable order regardless of presentation.
  for (const first of deck) {
    if (first.id > first.partner) continue
    const second = deck[first.partner - 1]
    const a = byId.get(first.id)
    const b = byId.get(second.id)
    // Compare matched ratings. A side-by-side choice adds one vote,
    // oriented toward the selected design regardless of left/right order.
    let delta = 0
    if (a && b) delta = a.vote - b.vote
    else if (a?.other) delta = a.vote - 1
    else if (b?.other) delta = 1 - b.vote
    if (!delta) continue
    const axis = scores.get(first.axis) ?? { first, second, score: 0 }
    axis.score += delta
    scores.set(first.axis, axis)
  }
  return scores
}

function contrastPreferences(answers: z.infer<typeof answer>[]): Preferences | null {
  const favor: string[] = [],
    avoid: string[] = [],
    usability: string[] = []
  for (const { first, second, score } of contrastScores(answers).values()) {
    if (Math.abs(score) < 2) continue
    if (first.usability) {
      // Only the first example models a usability practice worth repeating.
      if (score > 0) usability.push(first.trait)
    } else {
      favor.push(score > 0 ? first.trait : second.trait)
      avoid.push(score > 0 ? second.trait : first.trait)
    }
  }
  if (!favor.length && !usability.length) return null
  return { favor, avoid, ...(usability.length ? { usability } : {}) }
}

// Suggest a trait once it leads by two points, by a quarter of its own evidence and by more than
// chance would explain.
function runningPreferences(scores: GutRunning['scores']): Preferences | null {
  const favor: string[] = [],
    avoid: string[] = [],
    usability: string[] = []
  for (const [key, first, second] of axes) {
    const [a, b] = scores[key] ?? [0, 0]
    const lead = a - b
    if (Math.abs(lead) < 2 || Math.abs(lead) * 4 < a + b || lead * lead < 1.96 * (a + b)) continue
    if (usabilityAxes.includes(key)) {
      if (lead > 0) usability.push(first)
    } else {
      favor.push(lead > 0 ? first : second)
      avoid.push(lead > 0 ? second : first)
    }
  }
  if (!favor.length && !usability.length) return null
  return { favor, avoid, ...(usability.length ? { usability } : {}) }
}

// Earlier fixed rounds become a starting tally, so nobody loses what they already taught it.
export function gutRunning(result?: GutResult): GutRunning {
  if (result?.version === 3) return result
  const next: GutRunning = { version: 3, enabled: result?.enabled ?? true, count: 0, scores: {} }
  if (!result) return next
  if (result.version === 2) {
    next.count = result.answers.length
    for (const [key, { score }] of contrastScores(result.answers))
      next.scores[key as Axis] = [Math.max(score, 0), Math.max(-score, 0)]
    return next
  }
  next.count = result.votes.length
  const earlier = gutPreferences({ ...result, enabled: true })
  for (const [key, first, second] of axes) {
    // Original rounds share only some traits with the current designs.
    const points = (trait: string) =>
      earlier?.favor.includes(trait) ? 2 : earlier?.avoid.includes(trait) ? -2 : 0
    const lead = points(first) - points(second)
    if (lead) next.scores[key] = [Math.max(lead, 0), Math.max(-lead, 0)]
  }
  return next
}

export function addGutChanges(result: GutResult | undefined, changes: GutChanges): GutRunning {
  const before = gutRunning(result)
  const scores = { ...before.scores }
  for (const key of axisKeys) {
    const added = changes.scores[key]
    if (!added) continue
    let [a, b] = (scores[key] ?? [0, 0]).map((n, i) => Math.max(0, n + added[i]))
    // Halve old evidence so recent choices can still change a long-held preference.
    while (a + b > 40) [a, b] = [Math.round(a / 2), Math.round(b / 2)]
    scores[key] = [a, b]
  }
  return { ...before, count: Math.max(0, before.count + changes.count), scores }
}

export const exampleAxis = (e: GutExample) => ('pair' in e ? e.pair.axis : e.axis)
const exampleKey = (e: GutExample) =>
  ('pair' in e ? pairKey(e.pair) : e.photo + '/' + e.axis) + '/' + e.side
// Keeps only what identifies the design, so a Gut Check card can be passed in as it is.
export const exampleOf = (e: GutExample): GutExample =>
  'pair' in e ? { pair: e.pair, side: e.side } : { photo: e.photo, axis: e.axis, side: e.side }
export function mergeExamples(
  a: GutChanges['examples'] = [],
  b: GutChanges['examples'] = [],
): NonNullable<GutChanges['examples']> {
  const merged = [...a]
  for (const next of b) {
    const at = merged.findLastIndex(
      (e) => exampleKey(e) === exampleKey(next) && !e.undo !== !next.undo,
    )
    if (at < 0) merged.push(next)
    else merged.splice(at, 1)
  }
  return merged.slice(-100)
}
// Keeps the latest few winners for each side of a trait.
export function addExamples(saved: GutExample[] = [], changes: GutChanges['examples'] = []) {
  const all = mergeExamples(saved, changes).filter((e) => !e.undo)
  const kept = new Map<string, number>()
  return all
    .reverse()
    .filter((e) => {
      const key = exampleAxis(e) + e.side
      const n = (kept.get(key) ?? 0) + 1
      kept.set(key, n)
      return n <= examplesPerTrait
    })
    .reverse()
    .map(exampleOf)
}
// Leaves out real images that Gut Check no longer has.
export const examplesOf = (trait: string, saved: GutExample[] = []) =>
  saved.filter(
    (e) =>
      ('pair' in e || photoById(e.photo)) &&
      axes.find(([key]) => key === exampleAxis(e))?.[e.side ? 2 : 1] === trait,
  )

export function gutPreferences(result?: GutResult): Preferences | null {
  if (!result?.enabled) return null
  if (result.version === 3) return runningPreferences(result.scores)
  if (result.version === 2) return contrastPreferences(result.answers)
  const favor: string[] = [],
    avoid: string[] = []
  for (const [label, ids] of features) {
    const evidence = ids.map((id) => {
      const vote = result.votes[id - 1]
      if (vote === 1) return 0
      const alternatives = designIds.filter(
        (other) => (other - id) % 3 === 0 && !ids.includes(other),
      )
      if (!alternatives.some((other) => result.votes[other - 1] !== vote)) return 0
      return vote - 1
    })
    const score = evidence.reduce((sum, value) => sum + value, 0)
    if (score >= 2) favor.push(label)
    if (score <= -2) avoid.push(label)
  }
  return favor.length || avoid.length ? { favor, avoid } : null
}

export function gutSummary(prefs: ReturnType<typeof gutPreferences>) {
  if (!prefs) return ''
  return [
    prefs.favor.length && 'Favor ' + prefs.favor.join(', ').toLowerCase() + '.',
    prefs.avoid.length && 'Use less of ' + prefs.avoid.join(', ').toLowerCase() + '.',
    prefs.usability?.length &&
      'Prioritize ' + prefs.usability.join(', ').toLowerCase() + ' for usability.',
  ]
    .filter(Boolean)
    .join(' ')
}
