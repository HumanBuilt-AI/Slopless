import sharp from 'sharp'
import { z } from 'zod'
import { Problem } from './model'

const attempt = z.number().int().min(1).max(10)
export const parentSchema = z.strictObject({ loop_id: z.uuid(), attempt })
export type Parent = z.infer<typeof parentSchema>
export type HistoryBrief = {
  studio?: import('./portable').Portable
  project: string
  task: string
  direction: string
  text: string
  references: { id: string; title: string }[]
  parent?: Parent
}
export type HistoryStart = HistoryBrief & {
  generatedModel?: string
  autonomous?: {
    model: string
    director_provider?: 'gemini' | 'claude'
    director_requests?: number
    director_estimate_usd?: number | null
    claude_requests?: number
    image_attempts: number
    image_estimate_usd: number | null
    claude_estimate_usd?: number | null
  }
  provider: string
  concepts: number
  target: number
  max_calls: number
  brief_id: string
  created: number
  expires: number
  // Only on a finished piece added from outside a loop.
  note?: string
}
export type HistoryEvent =
  | {
      kind: 'plan'
      attempt: 0
      concepts: {
        name: string
        rationale: string
        prompt: string
        composition?: import('./studio').ArtDirection
      }[]
      directorTokens?: { input: number; output: number }
      claudeTokens?: { input: number; output: number }
    }
  | {
      kind: 'request'
      composition?: import('./studio').ArtDirection
      attempt: number
      prompt: string
      name?: string
      rationale?: string
      from?: number
      refinement: boolean
      mode: string
    }
  | {
      kind: 'image'
      attempt: number
      model: string
      estimate: number | null
      tokens: number | null
    }
  | {
      kind: 'review'
      composition?: import('./studio').ArtDirection
      directorTokens?: { input: number; output: number }
      claudeTokens?: { input: number; output: number }
      attempt: number
      score: number
      eligible: boolean
      scores: Record<string, number | null>
      observation: string
      preserve: string
      change: string
      hard_failures: string[]
    }
export type HistoryUpdate = {
  id: string
  phase: string
  winner: number | null
  start?: HistoryStart
  event?: HistoryEvent
  image?: string
}
export const choiceSchema = z.strictObject({
  pick: attempt.nullable(),
  revisit: z.array(attempt).max(10),
  reason: z.string().trim().max(1200),
  cost: z.number().nonnegative().max(100000).nullable(),
})
export type Choice = z.infer<typeof choiceSchema>
export type HistorySummary = {
  id: string
  project: string
  task: string
  created: number
  phase: string
  winner: number | null
}
// The list also names the attempt whose artwork stands for each session.
export type HistoryEntry = HistorySummary & { pick: number | null; cover: number | null }
export type Session = HistorySummary & {
  brief: HistoryStart
  events: HistoryEvent[]
  choice: Choice | null
  version: number
}
export interface CreativeHistory {
  publish?(input: import('./briefs').BriefInput): Promise<void>
  list(offset: number): Promise<HistoryEntry[]>
  get(id: string): Promise<Session | null>
  image(id: string, attempt: number): Promise<string | null>
  update(id: string, version: number, choice: Choice | null): Promise<boolean>
  // Saves a finished piece as its own session. False when that ID was already used.
  add(id: string, brief: HistoryStart, image: string): Promise<boolean>
}
// Your own pick comes first, then the agent's, then the newest image.
export const withCover = (s: HistorySummary, choice: Choice | null, last?: number) => {
  const pick = choice?.pick ?? null
  return { ...s, pick, cover: pick ?? s.winner ?? last ?? null }
}
export const finishedPhase = 'finished'
export const finishedEvents: HistoryEvent[] = [
  { kind: 'image', attempt: 1, model: 'upload', estimate: null, tokens: null },
]
export const pieceEvents = (brief: HistoryStart) =>
  brief.generatedModel
    ? finishedEvents.map((e) => ({ ...e, model: brief.generatedModel! }))
    : finishedEvents
export const historyAction = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('list'),
    offset: z.number().int().min(0).max(100000).default(0),
  }),
  z.strictObject({ action: z.literal('open'), id: z.uuid() }),
  z.strictObject({
    action: z.literal('image'),
    id: z.uuid(),
    attempt,
    small: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal('save'),
    id: z.uuid(),
    version: z.number().int().nonnegative(),
    choice: choiceSchema,
  }),
  z.strictObject({
    action: z.literal('delete'),
    id: z.uuid(),
    version: z.number().int().nonnegative(),
  }),
])
export const activeSession = (s: Session) =>
  ['ready', 'generating', 'review'].includes(s.phase) && s.brief.expires > Date.now()
export function hasImage(s: Session, n: number) {
  return s.events.some((e) => e.kind === 'image' && e.attempt === n)
}
export async function historyRequest(db: CreativeHistory, raw: unknown) {
  const a = historyAction.parse(raw)
  if (a.action === 'list') return db.list(a.offset)
  const missing = new Problem(404, 'This saved session is unavailable.')
  if (a.action === 'image') {
    const image = await db.image(a.id, a.attempt)
    if (!image) throw missing
    const full = Buffer.from(image, 'base64')
    const bytes = a.small
      ? await sharp(full)
          .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer()
      : full
    return new Response(new Uint8Array(bytes), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' },
    })
  }
  const s = await db.get(a.id)
  if (!s) throw missing
  if (a.action === 'open') return s
  if (activeSession(s)) throw new Problem(409, 'Finish or stop the session before changing it.')
  if (a.action === 'save') {
    const { pick, revisit } = a.choice
    if ((pick !== null && !hasImage(s, pick)) || revisit.some((n) => !hasImage(s, n)))
      throw new Problem(422, 'Choose a saved image in this session.')
  }
  if (!(await db.update(a.id, a.version, a.action === 'save' ? a.choice : null)))
    throw new Problem(409, 'This session changed. Reopen it to see the latest version.')
  return { ok: true }
}
