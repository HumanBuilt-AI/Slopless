import { send } from '@vercel/queue'
import { z } from 'zod'
import { read, status } from './creative-loop'
import type { LoopStore } from '../lib/store'

// Never send briefs, prompts, images or credentials through the queue.
export const jobSchema = z.strictObject({ owner: z.uuid(), loop: z.uuid() })
type Job = z.infer<typeof jobSchema>
export async function enqueue(job: Job, revision: string) {
  await send('slopless-creative', jobSchema.parse(job), {
    idempotencyKey: job.loop + '-' + revision,
    retentionSeconds: 3600,
  })
}

export async function dispatch(db: LoopStore, job: Job, publish = enqueue) {
  try {
    await publish(job, 'start')
  } catch {
    // Delivery may have succeeded despite a lost acknowledgment. Stop only
    // the named loop and never submit another start on the client's behalf.
    await status(db, job.loop).catch(() => undefined)
    throw Error(
      'Could not confirm worker delivery. Check Work in Slopless and provider usage. Do not retry.',
    )
  }
}

// Each delivery performs at most one reserved operation. A redelivery after
// a crash resumes from durable state, never from the original provider request.
export async function advance(
  db: LoopStore,
  job: Job,
  work: (id: string) => Promise<string>,
  publish = enqueue,
) {
  const result = await work(job.loop)
  if (result === 'busy') throw Error('Worker operation still in progress.')
  if (result === 'idle' || result === 'interrupted') return
  const row = await read(db)
  if (
    row?.state.loop_id !== job.loop ||
    !row.state.worker ||
    !['ready', 'review', 'generating'].includes(row.state.phase)
  )
    return
  if (row.state.worker.pending) throw Error('Worker operation still in progress.')
  await publish(job, row.revision)
}
