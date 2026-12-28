import { z } from 'zod'
import { digest } from '../lib/store'
import type { Provider } from './generate'

export const concept = z.strictObject({
  name: z.string().trim().min(1).max(80),
  rationale: z.string().trim().min(1).max(240),
  prompt: z.string().trim().min(1).max(1200),
})
export const automation = z.object({
  model: z.string().regex(/^(?:anthropic\/)?claude-[a-z0-9.-]{1,90}$/),
  hashes: z.array(z.string().length(64)).min(1).max(4),
  calls: z.number().int().min(0).max(5),
  pending: z.enum(['planning', 'generating', 'reviewing']).optional(),
  since: z.number().optional(),
  inputTokens: z.number().nonnegative().default(0),
  outputTokens: z.number().nonnegative().default(0),
})
export type Automation = z.infer<typeof automation>
export function director(owner?: string) {
  if (!owner || process.env.VERCEL_ENV === 'preview') return
  const allowed = process.env.SLOPLESS_AUTONOMOUS_USERS?.split(',').map((x) => x.trim())
  const model = automation.shape.model.safeParse(process.env.SLOPLESS_CLAUDE_MODEL)
  if (allowed?.includes(owner) && model.success) return model.data
}
export function quote(provider: Provider, model: string, count: number) {
  const price = (key: string, calls: number) => {
    const n = Number(process.env[key])
    return Number.isFinite(n) && n > 0 ? Number((calls * n).toFixed(6)) : null
  }
  return {
    model,
    image_attempts: count,
    claude_requests: 1 + count,
    image_estimate_usd: price('SLOPLESS_' + provider.toUpperCase() + '_ESTIMATE_USD', count),
    claude_estimate_usd: price('SLOPLESS_CLAUDE_ESTIMATE_USD', 1 + count),
    billing:
      'Claude and image charges share a $10 limit. Estimates do not authorize spending. Null means unknown.',
    sharing:
      (model.startsWith('anthropic/')
        ? 'Vercel AI Gateway and Anthropic receive'
        : 'Anthropic receives') +
      ' the saved brief, selected references and generated artwork for Claude planning and review. The image provider receives prompts, selected references and the source artwork for edits. Private history is required.',
    instructions:
      'Show both request limits, costs and data sharing. Only after explicit approval, repeat the preview plan with its preview_id and approved:true. After start, the worker runs independently. Only check status or stop. Do not call generation or review tools.',
  }
}
export function previewId(parts: unknown[]) {
  return digest(JSON.stringify(parts))
}
