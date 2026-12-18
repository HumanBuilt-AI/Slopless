import { z } from 'zod'
import { designIds, type GutResult } from './gut-check'
import { deck, type Card } from './gut-deck'

export const singles = 24
export const reactions = 30
const draft = z.object({
  version: z.union([z.literal(1), z.literal(2)]).default(1),
  order: z.array(z.number().int().min(1).max(deck.length)).max(reactions),
  votes: z.array(z.number().int().min(0).max(2)).max(reactions),
})
export type Round = z.infer<typeof draft>
const pairs = deck.filter((c) => c.id < c.partner)
function shuffle<T>(items: T[]) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
const orient = (card: Card) => (Math.random() < 0.5 ? card.id : card.partner)

export function start(): Round {
  // Each adjacent pair of tasks covers all ten axes. Distribute the ten
  // axes across five such groups, leaving two slots for extra style examples.
  const groups = shuffle([0, 1, 2, 3, 4, 5])
  const axes = Array.from(new Set(pairs.map((c) => c.axis)))
  const first = shuffle(
    groups.flatMap((group, index) => {
      const cards = pairs.slice(group * 10, group * 10 + 10)
      if (index === 5)
        return [0, 5].map((i) => shuffle(cards.slice(i, i + 5).filter((c) => !c.usability))[0])
      return cards.filter((c) => c.axis === axes[index] || c.axis === axes[index + 5])
    }),
  ).map(orient)
  return { version: 2, order: [...first, ...first.map((id) => deck[id - 1].partner)], votes: [] }
}

function followUp(order: number[], votes: number[]) {
  const scores = new Map<string, number>()
  const asked = new Set<string>()
  votes.forEach((vote, i) => {
    const card = deck[order[i] - 1]
    const delta = (vote - 1) * (card.id < card.partner ? 1 : -1)
    scores.set(card.axis, (scores.get(card.axis) ?? 0) + delta)
    if (i >= singles) asked.add(card.axis)
  })
  // A one-point lean can become a preference with one more choice.
  // Follow ties with fresh comparisons, and revisit strong signals last.
  function rank(card: Card) {
    const strength = Math.abs(scores.get(card.axis) ?? 0)
    return (strength === 1 ? 0 : strength === 0 ? 2 : 4) + Number(asked.has(card.axis))
  }
  const previous = deck[order[votes.length - 1] - 1]
  const available = pairs.filter(
    (c) => !order.includes(c.id) && !order.includes(c.partner) && c.task !== previous.task,
  )
  return orient(shuffle(available).sort((a, b) => rank(a) - rank(b))[0])
}

export function advance(round: Round, vote: number): Round {
  const votes = [...round.votes, vote]
  const order = round.order.slice()
  if (
    round.version === 2 &&
    votes.length >= singles &&
    votes.length < reactions &&
    votes.length === order.length
  )
    order.push(followUp(order, votes))
  return { ...round, order, votes }
}
export function undoVote(round: Round): Round {
  const votes = round.votes.slice(0, -1)
  const order =
    round.version === 1 ? round.order : round.order.slice(0, Math.max(singles, votes.length + 1))
  return { ...round, votes, order }
}
export function savedRound(saved: GutResult): Round {
  if (saved.version === 1) return { version: 1, order: designIds, votes: saved.votes }
  const answers = [
    ...saved.answers.filter((a) => !a.other),
    ...saved.answers.filter((a) => a.other),
  ]
  return { version: 2, order: answers.map((a) => a.id), votes: answers.map((a) => a.vote) }
}
export function resultOf({ version, order, votes }: Round): GutResult | null {
  if (version === 1)
    return votes.length === designIds.length
      ? { version, enabled: true, votes: designIds.map((id) => votes[order.indexOf(id)]) }
      : null
  if (votes.length !== reactions) return null
  return {
    version,
    enabled: true,
    answers: order.map((id, i) => ({
      id,
      vote: votes[i],
      ...(i >= singles ? { other: deck[id - 1].partner } : {}),
    })),
  }
}

export function readDraft(value: unknown): Round | null {
  const r = draft.safeParse(value)
  if (!r.success) return null
  const { version, order, votes } = r.data
  if (version === 1)
    return order.length === designIds.length &&
      designIds.every((id) => order.includes(id)) &&
      votes.length > 0 &&
      votes.length <= designIds.length
      ? r.data
      : null
  if (order.length !== Math.min(reactions, Math.max(singles, votes.length + 1))) return null
  const used = new Set(order.slice(0, singles))
  if (used.size !== singles || [...used].some((id) => !used.has(deck[id - 1].partner))) return null
  for (const id of order.slice(singles)) {
    const other = deck[id - 1].partner
    if (used.has(id) || used.has(other)) return null
    used.add(id)
    used.add(other)
  }
  return r.data
}
