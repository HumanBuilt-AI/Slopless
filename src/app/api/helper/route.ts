import { profile, reserveSpend } from '@/lib/spending'
import OpenAI from 'openai'
import { access, failure } from '@/lib/server'
import { guideAnswer, instructions } from '@/lib/helper'
import { helperRequest } from '@/lib/helper-chat'
import { Problem } from '@/lib/model'

export const runtime = 'nodejs'
export const maxDuration = 60

// Each server instance keeps its own count, so this slows a runaway client rather than
// enforcing an exact quota. Set a monthly budget with the provider as well.
const windowMs = 10 * 60_000
const perWindow = 20
const recent = new Map<string, number[]>()
function allow(person: string, now = Date.now()) {
  if (recent.size > 5000) recent.clear()
  const calls = (recent.get(person) ?? []).filter((t) => now - t < windowMs)
  if (calls.length >= perWindow)
    throw new Problem(429, 'That’s a lot of questions at once. Try again in a few minutes.')
  recent.set(person, [...calls, now])
}

function reply(body: string | ReadableStream<Uint8Array>, source: 'ai' | 'guide') {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Helper': source,
    },
  })
}

export async function POST(req: Request) {
  try {
    const store = await access(req)
    if (Number(req.headers.get('content-length')) > 60_000)
      throw new Problem(413, 'That message is too long.')
    const input = helperRequest.parse(await req.json())
    // Guests get the written guide, matching the limit on their other AI features.
    if (!process.env.OPENAI_API_KEY || store.guest) return reply(guideAnswer(input), 'guide')
    allow(store.setupScope ?? 'local')

    const stop = new AbortController()
    req.signal.addEventListener('abort', () => stop.abort())
    const client = new OpenAI({
      maxRetries: 0,
      timeout: 30_000,
      baseURL: 'https://api.openai.com/v1',
      fetchOptions: { redirect: 'error' },
    })
    let events
    try {
      const model = process.env.OPENAI_HELPER_MODEL || 'gpt-6-luna'
      await reserveSpend(profile('openai-helper', model))
      events = await client.responses.create(
        {
          model,
          store: false,
          stream: true,
          max_output_tokens: 1500,
          reasoning: { effort: 'low' },
          instructions: instructions(input),
          input: input.messages.map((m) => ({
            role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
            content: m.text,
          })),
        },
        { signal: stop.signal },
      )
    } catch (e) {
      // The guide can still help when the model is unavailable.
      console.error('Helper model failed', e instanceof Error ? e.name : 'unknown')
      return reply(guideAnswer(input), 'guide')
    }
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        let sent = false
        try {
          for await (const event of events) {
            if (event.type !== 'response.output_text.delta' || !event.delta) continue
            sent = true
            controller.enqueue(encoder.encode(event.delta))
          }
        } catch (e) {
          if (!stop.signal.aborted)
            console.error('Helper stream failed', e instanceof Error ? e.name : 'unknown')
          if (sent) return controller.error(e)
        }
        if (!sent && !stop.signal.aborted) controller.enqueue(encoder.encode(guideAnswer(input)))
        controller.close()
      },
      cancel() {
        stop.abort()
      },
    })
    return reply(body, 'ai')
  } catch (e) {
    return failure(e)
  }
}
