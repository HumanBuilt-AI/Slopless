import { artDirection } from '../lib/studio'
import { z } from 'zod'
import { digest } from '../lib/store'
import { profile } from '../lib/spending'
import type { Provider } from './generate'

export const concept = z.strictObject({
  composition: artDirection.optional(),
  name: z.string().trim().min(1).max(80),
  rationale: z.string().trim().min(1).max(240),
  prompt: z.string().trim().min(1).max(1200),
})
export const directorChoice = z.enum(['claude', 'gemini'])
type Choice = z.infer<typeof directorChoice>
const claudeModel = z.string().regex(/^(?:anthropic\/)?claude-[a-z0-9.-]{1,90}$/)
const geminiModel = 'gemini-3.6-flash'
export const directorProvider = (model: string): Choice =>
  model === geminiModel ? 'gemini' : 'claude'
export const directorProfile = (model: string, stage: 'plan' | 'review') =>
  profile(`${directorProvider(model)}-${stage}`, model)

export const automation = z.object({
  model: z.union([claudeModel, z.literal(geminiModel)]),
  hashes: z.array(z.string().length(64)).min(1).max(4),
  calls: z.number().int().min(0).max(5),
  pending: z.enum(['planning', 'generating', 'reviewing']).optional(),
  since: z.number().optional(),
  inputTokens: z.number().nonnegative().default(0),
  outputTokens: z.number().nonnegative().default(0),
})
export type Automation = z.infer<typeof automation>
export function director(owner?: string, choice?: Choice) {
  if (!owner || process.env.VERCEL_ENV === 'preview') return
  const allowed = process.env.SLOPLESS_AUTONOMOUS_USERS?.split(',').map((x) => x.trim())
  if (!allowed?.includes(owner)) return
  const selected = choice ?? process.env.SLOPLESS_DIRECTOR_PROVIDER ?? 'claude'
  if (selected === 'gemini') return process.env.GEMINI_API_KEY ? geminiModel : undefined
  if (selected !== 'claude') return
  const model = claudeModel.safeParse(process.env.SLOPLESS_CLAUDE_MODEL)
  if (model.success) return model.data
}
export function hasDirector(owner: string) {
  return !!(director(owner, 'claude') || director(owner, 'gemini'))
}
export function directorTokens(worker: Automation) {
  const tokens = { input: worker.inputTokens, output: worker.outputTokens }
  return directorProvider(worker.model) === 'claude'
    ? { claudeTokens: tokens }
    : { directorTokens: tokens }
}
export function quote(provider: Provider, model: string, count: number) {
  const price = (key: string, calls: number) => {
    const n = Number(process.env[key])
    return Number.isFinite(n) && n > 0 ? Number((calls * n).toFixed(6)) : null
  }
  const selected = directorProvider(model)
  const gemini = selected === 'gemini'
  const estimate = price(
    gemini ? 'SLOPLESS_GEMINI_DIRECTOR_ESTIMATE_USD' : 'SLOPLESS_CLAUDE_ESTIMATE_USD',
    count + 1,
  )
  return {
    model,
    director_provider: selected,
    director_requests: 1 + count,
    director_estimate_usd: estimate,
    image_attempts: count,
    ...(!gemini ? { claude_requests: 1 + count, claude_estimate_usd: estimate } : {}),
    image_estimate_usd: price('SLOPLESS_' + provider.toUpperCase() + '_ESTIMATE_USD', count),
    billing:
      'Direction and image charges share a $10 limit. Estimates do not authorize spending. Null means unknown.',
    sharing:
      (gemini
        ? 'Google receives'
        : model.startsWith('anthropic/')
          ? 'Vercel AI Gateway and Anthropic receive'
          : 'Anthropic receives') +
      ' the saved brief, selected references and generated artwork for planning and review. ' +
      (provider === 'gemini' ? 'Google' : 'OpenAI') +
      ' receives prompts, selected references and the source artwork for edits. Private history is required.',
    instructions:
      'Show both request limits, costs and data sharing. Only after explicit approval, repeat the preview plan with its preview_id and approved:true. After start, the worker runs independently. Only check status or stop. Do not call generation or review tools.',
  }
}
export function previewId(parts: unknown[]) {
  return digest(JSON.stringify(parts))
}
