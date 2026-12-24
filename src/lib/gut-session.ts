import { z } from 'zod'
import { axisKeys, axisSchema, pairKey, pairSchema, randomPair, type Axis } from './gut-pairs'
import { gutChangesSchema, type GutChanges } from './gut-check'

const side = z.union([z.literal(0), z.literal(1)])
// `both` shows a pair side by side. Otherwise the two sides appear a few cards apart.
const card = z.strictObject({ pair: pairSchema, side, both: z.boolean().optional() })
const vote = z.number().int().min(0).max(2)
const sessionSchema = z.strictObject({
  planned: z.number().int().min(0),
  queue: z.array(card).min(1).max(40),
  later: z.array(z.strictObject({ card, at: z.number().int() })).max(20),
  // First ratings waiting for their matched design.
  waiting: z.record(z.string(), vote),
  history: z.array(z.strictObject({ card, vote, first: vote.optional() })).max(20),
  recent: z.array(z.number().int()).max(4),
  asked: z.partialRecord(axisSchema, z.number().int().min(0)),
  // Points that haven't reached the library yet.
  unsaved: gutChangesSchema,
})
export type GutCard = z.infer<typeof card>
export type GutSession = z.infer<typeof sessionSchema>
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
  return { count: a.count + sign * b.count, scores }
}

function plan(session: GutSession): GutSession {
  const s = {
    ...session,
    queue: [...session.queue],
    later: [...session.later],
    asked: { ...session.asked },
  }
  while (s.queue.length < ahead) {
    const at = s.planned++
    const both = at % 5 === 4
    if (!both && s.later.length && s.later[0].at <= at) {
      s.queue.push(s.later.shift()!.card)
      continue
    }
    // Ask about every trait evenly, in an unpredictable order.
    const fewest = Math.min(...axisKeys.map((key) => s.asked[key] ?? 0))
    const open: Axis[] = axisKeys.filter((key) => (s.asked[key] ?? 0) === fewest)
    const axis = open[Math.floor(Math.random() * open.length)]
    const pair = randomPair(axis, s.recent)
    const first = Math.random() < 0.5 ? 0 : 1
    s.asked[axis] = fewest + 1
    s.recent = [...s.recent, pair.family].slice(-4)
    s.queue.push({ pair, side: first, ...(both ? { both } : {}) })
    if (!both) s.later.push({ card: { pair, side: first ? 0 : 1 }, at: at + gap })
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
function earned(card: GutCard, vote: number, first?: number) {
  if (card.both) return points(card, vote - 1)
  return points(card, first === undefined ? 0 : vote - first)
}

export function react(session: GutSession, vote: number): GutSession {
  const [card, ...queue] = session.queue
  const key = pairKey(card.pair)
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
    unsaved: mergeChanges(session.unsaved, earned(card, vote, first)),
  })
}

export function undo(session: GutSession): GutSession {
  const last = session.history.at(-1)
  if (!last) return session
  const { card, vote, first } = last
  const key = pairKey(card.pair)
  const waiting = { ...session.waiting }
  if (first !== undefined) waiting[key] = first
  else delete waiting[key]
  return {
    ...session,
    waiting,
    queue: [card, ...session.queue],
    history: session.history.slice(0, -1),
    unsaved: mergeChanges(session.unsaved, earned(card, vote, first), -1),
  }
}

export function readSession(value: unknown): GutSession | null {
  const parsed = sessionSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
