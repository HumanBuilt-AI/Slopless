import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { Problem } from './model'

// Profiles name a specific request shape. Bump the version whenever limits,
// pricing inputs, API endpoints or provider settings change.
export type Operation =
  | 'openai-image'
  | 'gemini-image'
  | 'gemini-plan'
  | 'gemini-review'
  | 'claude-plan'
  | 'claude-review'
  | 'openai-helper'
  | 'openai-vision'
export const profile = (op: Operation, model: string) => 'v1:' + op + ':' + model
const amount = z.number().int().min(0).max(10_000_000)
const decision = z.discriminatedUnion('state', [
  z.strictObject({
    state: z.literal('reserved'),
    ticket: z.uuid(),
    maximum: amount.positive(),
    remaining: amount,
  }),
  z.strictObject({ state: z.literal('available'), maximum: amount.positive(), remaining: amount }),
  z.strictObject({
    state: z.enum([
      'paused',
      'unreconciled',
      'unbounded',
      'insufficient',
      'duplicate',
      'unavailable',
    ]),
  }),
])

// Both limits live in the production database. Previews and offline installations can't spend.
async function rpc(name: string, args: object): Promise<unknown> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key || process.env.VERCEL_ENV === 'preview') return
  try {
    const endpoint = new URL('/rest/v1/rpc/' + name, url)
    if (endpoint.protocol !== 'https:') return
    const result = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: {
        apikey: key,
        ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    })
    if (result.ok) return await result.json()
  } catch {
    /* A missing, ambiguous or malformed response never authorizes work. */
  }
}

// One authoritative store for all instances. No per-process or SQLite
// fallback: either would create a second budget. Never retry an unknown debit.
export const ledger = {
  async request(profiles: string[], ticket: string | null): Promise<z.infer<typeof decision>> {
    const reply = decision.safeParse(await rpc('slo_ai_spending', { profiles, ticket }))
    return reply.success ? reply.data : { state: 'unavailable' }
  },
}

// Images an approved account asks for directly have a daily count instead of a dollar budget.
// Null means the count could not be read, which never authorizes an image.
export const allowance = {
  async request(take: boolean): Promise<number | null> {
    const reply = z
      .number()
      .int()
      .min(-1)
      .safeParse(await rpc('slo_image_allowance', { take }))
    return reply.success ? reply.data : null
  },
}
export async function imagesLeft(count: number) {
  const left = await allowance.request(false)
  if (left === null) return { state: 'unavailable' as const }
  const today = { images_left_today: left }
  return left >= count
    ? { state: 'available' as const, ...today }
    : { state: 'daily_limit' as const, ...today }
}
export const imageBlocked = (state: string) =>
  new Problem(
    409,
    state === 'daily_limit'
      ? 'Not enough Slopless images left today. The count resets at midnight UTC. Nothing was generated.'
      : 'Slopless images are unavailable because the daily count could not be read. Its database migration may not have been applied. Nothing was generated.',
  )
export async function takeImage() {
  const left = await allowance.request(true)
  if (left === null) throw imageBlocked('unavailable')
  if (left < 0) throw imageBlocked('daily_limit')
}
export async function preflight(profiles: string[]) {
  const result = await ledger.request(profiles, null)
  if (result.state === 'available' && result.maximum <= result.remaining)
    return {
      limit_usd: 10,
      state: 'available' as const,
      maximum_usd: result.maximum / 1e6,
      remaining_usd: result.remaining / 1e6,
    }
  return {
    limit_usd: 10,
    state:
      result.state === 'available' || result.state === 'reserved' ? 'unavailable' : result.state,
  }
}
export const blocked = (state: string) =>
  new Problem(
    409,
    'Shared $10 spending limit. Paid requests blocked (' +
      state +
      '). No provider call authorized. Check prior charges and verified request ceilings before continuing.',
  )
export async function reserveSpend(name: string) {
  const ticket = randomUUID()
  const result = await ledger.request([name], ticket)
  if (
    result.state !== 'reserved' ||
    result.ticket !== ticket ||
    result.maximum + result.remaining > 10_000_000
  )
    throw blocked(result.state)
}
