import { z } from 'zod'
import { projectName } from './model'
import { portableSchema } from './portable'
import { selectionLimit } from './selection'

const id = z.string().min(1).max(128)
const picks = z.array(id).max(selectionLimit)
export const briefTitle = z.string().trim().min(1).max(100)
// What the form held, so the same choices can start another brief.
const choices = z.object({
  override: z.string().max(60),
  mode: z.enum(['auto', 'pick']),
  selected: picks,
  excluded: picks,
})
export const briefBody = z.object({
  task: z.string().trim().min(1).max(1500),
  text: z.string().min(1).max(200_000),
  direction: projectName,
  images: z.array(z.object({ id, title: z.string().max(100), preview: z.boolean() })).max(40),
  choices,
  portable: portableSchema.optional(),
})
export const briefInput = briefBody.extend({
  id: z.uuid(),
  project: projectName,
  title: briefTitle,
})
export type BriefInput = z.infer<typeof briefInput>
export type SavedBrief = BriefInput & { created: string }
// Enough to list a brief without loading its text.
export type BriefSummary = Pick<
  SavedBrief,
  'id' | 'project' | 'title' | 'direction' | 'images' | 'created'
> & { source?: { id: string; attempt: number } | null }
export const summarize = (brief: SavedBrief): BriefSummary => ({
  id: brief.id,
  project: brief.project,
  title: brief.title,
  direction: brief.direction,
  images: brief.images,
  ...(brief.portable?.studio ? { source: brief.portable.studio.source } : {}),
  created: brief.created,
})
export function titleFor(task: string) {
  const line = task.trim().split('\n')[0].trim()
  return line.length > 100 ? line.slice(0, 99).trimEnd() + '…' : line
}
