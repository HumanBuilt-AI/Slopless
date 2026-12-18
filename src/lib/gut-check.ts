import { z } from 'zod'

// The order on screen is random. Persist one reaction per design in stable ID order.
export const gutDraftKey = (user: string) => 'slopless-gut-v1-' + user
export const designIds = Array.from({ length: 12 }, (_, index) => index + 1)
export const gutCheckSchema = z.strictObject({
  version: z.literal(1),
  votes: z.array(z.number().int().min(0).max(2)).length(designIds.length),
  enabled: z.boolean(),
})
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

export function gutPreferences(result?: GutResult) {
  if (!result?.enabled) return null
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
  ]
    .filter(Boolean)
    .join(' ')
}
