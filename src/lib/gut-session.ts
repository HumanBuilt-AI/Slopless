import { z } from 'zod'
import {
  axisKeys,
  axisSchema,
  pairKey,
  pairSchema,
  randomPair,
  usabilityAxes,
  type Axis,
} from './gut-pairs'
import { gutChangesSchema, mergeExamples, type GutChanges, type GutExample } from './gut-check'

const side = z.union([z.literal(0), z.literal(1)])
// `both` shows a pair side by side. Otherwise a different design with the opposite trait follows
// a few cards later, and `match` links the two ratings.
const card = z.strictObject({
  pair: pairSchema,
  side,
  both: z.boolean().optional(),
  match: z.string().optional(),
})
const remembered = 30
const vote = z.number().int().min(0).max(2)
const sessionSchema = z.strictObject({
  planned: z.number().int().min(0),
  queue: z.array(card).min(1).max(40),
  later: z.array(z.strictObject({ card, at: z.number().int() })).max(20),
  // First ratings waiting for their matched design.
  waiting: z.record(z.string(), vote),
  history: z.array(z.strictObject({ card, vote, first: vote.optional() })).max(20),
  recent: z.array(z.number().int()).max(remembered),
  asked: z.partialRecord(axisSchema, z.number().int().min(0)),
  // Points that haven't reached the library yet.
  unsaved: gutChangesSchema,
})
export type GutCard = z.infer<typeof card>
export type GutSession = z.infer<typeof sessionSchema>
const matchKey = (card: GutCard) => card.match ?? pairKey(card.pair)
export const noChanges = (): GutChanges => ({ count: 0, scores: {} })
const gap = 6
const ahead = 3

export function mergeChanges(a: GutChanges, b: GutChanges, sign = 1): GutChanges {
  const scores: GutChanges['scores'] = {}
  for (const key of axisKeys) {
    const x = a.scores[key],
      y = b.scores[key]
    if (!x && !y) continue
    const sum: [number, number] = [
      (x?.[0] ?? 0) + sign * (y?.[0] ?? 0),
      (x?.[1] ?? 0) + sign * (y?.[1] ?? 0),
    ]
    if (sum[0] || sum[1]) scores[key] = sum
  }
  const examples = mergeExamples(
    a.examples,
    sign > 0 ? b.examples : b.examples?.map(({ undo, ...e }) => (undo ? e : { ...e, undo: true })),
  )
  return { count: a.count + sign * b.count, scores, ...(examples.length ? { examples } : {}) }
}

function plan(session: GutSession): GutSession {
  const s = {
    ...session,
    queue: [...session.queue],
    later: [...session.later],
    asked: { ...session.asked },
  }
  const add = (card: GutCard) => {
    s.recent = [...s.recent, card.pair.family].slice(-remembered)
    s.queue.push(card)
  }
  while (s.queue.length < ahead) {
    const at = s.planned++
    const both = at % 2 === 1
    if (!both && s.later.length && s.later[0].at <= at) {
      const { card } = s.later.shift()!
      const { axis, dark, serif, round } = card.pair
      // Pick the design now, so it is one that hasn't been shown lately.
      if (card.match)
        card.pair = { ...randomPair(axis, s.recent, s.queue.at(-1)?.pair), dark, serif, round }
      add(card)
      continue
    }
    // Ask about every trait evenly, in an unpredictable order.
    // Usability traits are too subtle to judge alone, so they only appear side by side.
    const keys: Axis[] = both ? axisKeys : axisKeys.filter((key) => !usabilityAxes.includes(key))
    const fewest = Math.min(...keys.map((key) => s.asked[key] ?? 0))
    const open = keys.filter((key) => (s.asked[key] ?? 0) === fewest)
    const axis = open[Math.floor(Math.random() * open.length)]
    const pair = randomPair(axis, s.recent, s.queue.at(-1)?.pair)
    const first = Math.random() < 0.5 ? 0 : 1
    // Those pairs look almost the same at a glance, so ask about them a third as often.
    s.asked[axis] = fewest + (usabilityAxes.includes(axis) ? 3 : 1)
    if (both) {
      add({ pair, side: first, both })
      continue
    }
    const match = String(at)
    add({ pair, side: first, match })
    s.later.push({ card: { pair, side: first ? 0 : 1, match }, at: at + gap })
  }
  return s
}

export const startSession = () =>
  plan({
    planned: 0,
    queue: [],
    later: [],
    waiting: {},
    history: [],
    recent: [],
    asked: {},
    unsaved: noChanges(),
  })

// A higher vote always favors the card's own side.
function points({ pair, side }: GutCard, lead: number): GutChanges {
  const forFirst = side === 0 ? lead : -lead
  return {
    count: 1,
    scores: lead ? { [pair.axis]: [Math.max(forFirst, 0), Math.max(-forFirst, 0)] } : {},
  }
}
// Matched designs also differ in ways that aren't tested, so a big gap counts no more than a small one.
function earned(card: GutCard, vote: number, first?: number, earlier: GutSession['history'] = []) {
  const lead = card.both ? vote - 1 : first === undefined ? 0 : Math.sign(vote - first)
  const changes = points(card, lead)
  // Remember the design that won, which may be the one rated a few cards earlier.
  const winner: GutExample | undefined =
    lead > 0
      ? card
      : lead < 0
        ? card.both
          ? { pair: card.pair, side: card.side ? 0 : 1 }
          : earlier.findLast((h) => !h.card.both && matchKey(h.card) === matchKey(card))?.card
        : undefined
  return winner ? { ...changes, examples: [{ pair: winner.pair, side: winner.side }] } : changes
}
// Winners among the last few ratings, for people who rated before designs were remembered.
export const recentExamples = ({ history }: GutSession) =>
  history.flatMap(
    ({ card, vote, first }, i) => earned(card, vote, first, history.slice(0, i)).examples ?? [],
  )

export function react(session: GutSession, vote: number): GutSession {
  const [card, ...queue] = session.queue
  const key = matchKey(card)
  const first = card.both ? undefined : session.waiting[key]
  const waiting = { ...session.waiting }
  if (first !== undefined) delete waiting[key]
  else if (!card.both) waiting[key] = vote
  return plan({
    ...session,
    queue,
    waiting,
    history: [...session.history, { card, vote, ...(first === undefined ? {} : { first }) }].slice(
      -20,
    ),
    unsaved: mergeChanges(session.unsaved, earned(card, vote, first, session.history)),
  })
}

export function undo(session: GutSession): GutSession {
  const last = session.history.at(-1)
  if (!last) return session
  const { card, vote, first } = last
  const key = matchKey(card)
  const waiting = { ...session.waiting }
  if (first !== undefined) waiting[key] = first
  else delete waiting[key]
  return {
    ...session,
    waiting,
    queue: [card, ...session.queue],
    history: session.history.slice(0, -1),
    unsaved: mergeChanges(
      session.unsaved,
      earned(card, vote, first, session.history.slice(0, -1)),
      -1,
    ),
  }
}

export function readSession(value: unknown): GutSession | null {
  const parsed = sessionSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
