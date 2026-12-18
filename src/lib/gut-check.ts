import { z } from 'zod'
import { deck, type Card } from './gut-deck'

// Legacy rounds store one reaction per design in stable ID order.
export const gutDraftKey = (user: string) => 'slopless-gut-v1-' + user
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
export const gutCheckSchema = z.discriminatedUnion('version', [legacy, contrasts])
export type GutResult = z.infer<typeof gutCheckSchema>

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

function contrastPreferences(answers: z.infer<typeof answer>[]): Preferences | null {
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

  const favor: string[] = [],
    avoid: string[] = [],
    usability: string[] = []
  for (const { first, second, score } of scores.values()) {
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

export function gutPreferences(result?: GutResult): Preferences | null {
  if (!result?.enabled) return null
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
