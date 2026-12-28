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

// One authoritative store for all instances. No per-process or SQLite
// fallback: either would create a second budget. Never retry an unknown debit.
export const ledger = {
  async request(profiles: string[], ticket: string | null): Promise<z.infer<typeof decision>> {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY
    if (!url || !key || process.env.VERCEL_ENV === 'preview') return { state: 'unavailable' }
    try {
      const endpoint = new URL('/rest/v1/rpc/slo_ai_spending', url)
      if (endpoint.protocol !== 'https:') return { state: 'unavailable' }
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
        body: JSON.stringify({ profiles, ticket }),
      })
      if (result.ok) return decision.parse(await result.json())
    } catch {
      /* A missing, ambiguous or malformed response never authorizes work. */
    }
    return { state: 'unavailable' }
  },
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
