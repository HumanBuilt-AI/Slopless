import { z } from 'zod'
import { designChecks, guidelines } from '../lib/brief'
import { auditState, instructions } from './guardrails'

const baseline = [
  {
    id: 'desktop',
    advice:
      'Inspect a wide render. Name the focal point and one detail specific to this product. Check type scale, alignment, contrast and whether repeated panels, badges or effects obscure the task.',
  },
  {
    id: 'phone',
    advice:
      'Inspect a narrow render with real copy. Record the width and check wrapping, image crops, overflow and access to the primary action.',
  },
  {
    id: 'keyboard',
    advice:
      'Follow the main flow with the keyboard. Check focus visibility and order, activation, dismissal and where focus returns.',
  },
  {
    id: 'states',
    advice:
      'Exercise a difficult state such as an empty result, a very long label or a failed save. Check the recovery path and remove invented claims or filler.',
  },
]

export function reviewPlan(task: string) {
  const contextual = designChecks(task).filter(
    (g) => !['hierarchy', 'content', 'composition'].includes(g.id),
  )
  // Motion safety still applies when three other topics fill the brief.
  const motion = guidelines.find((g) => g.id === 'motion')
  if (motion?.when.test(task) && !contextual.includes(motion)) contextual.push(motion)
  return [...baseline, ...contextual.map(({ id, advice }) => ({ id, advice }))]
}

export const reviewInstructions =
  instructions +
  ' ' +
  'Inspect the rendered result when possible. Preserve deliberate choices and the user’s requirements. ' +
  'Report concrete observations against each ID with review_design. Mark unavailable checks honestly. ' +
  'Only fix issues within the requested scope. After a change inspect again with a new revision and the prior snapshot.'

const checkId = z.string().trim().min(1).max(32)
const revision = z.string().trim().min(1).max(120)
const task = z.string().trim().min(1).max(1500)
const finding = z.strictObject({
  id: checkId,
  observation: z.string().trim().min(1).max(400),
  fix: z.string().trim().min(1).max(240),
})
const choices = z.array(z.string().trim().min(1).max(180)).max(6)
const snapshot = z.strictObject({
  task,
  revision,
  open: z.array(finding).max(8),
  preserve: choices,
  audit: auditState.optional(),
})
export const reviewInput = {
  task: task.describe('Use the same task as get_design_brief.'),
  revision: revision.describe('Identify the inspected render, e.g. a commit and build number.'),
  evidence: z
    .array(
      z.discriminatedUnion('status', [
        finding.extend({ status: z.literal('issue') }),
        finding.omit({ fix: true }).extend({ status: z.enum(['pass', 'unavailable']) }),
      ]),
    )
    .max(8)
    .describe(
      'One row per check. Describe the observed UI or the reason inspection was unavailable. Include a proposed fix for each issue.',
    ),
  preserve: choices
    .optional()
    .describe('Intentional design choices to protect when addressing issues.'),
  previous: snapshot
    .optional()
    .describe('Pass the previous result snapshot unchanged to recheck a new revision.'),
}

export function reviewDesign(
  input: z.infer<z.ZodObject<typeof reviewInput>>,
  audit?: z.infer<typeof auditState>,
) {
  if (input.previous?.audit && !audit)
    throw Error('Recheck the measured renders before resolving issues.')
  const { task, revision, evidence, previous, preserve = previous?.preserve ?? [] } = input
  if (previous && (previous.task !== task || previous.revision === revision))
    throw Error('Recheck the same task on a different revision with fresh observations.')
  const ids = reviewPlan(task).map((g) => g.id)
  for (const rows of [evidence, previous?.open ?? []]) {
    if (
      new Set(rows.map((r) => r.id)).size !== rows.length ||
      rows.some((r) => !ids.includes(r.id))
    )
      throw Error('Use each check ID from the task review plan at most once.')
  }
  const open = new Map(previous?.open.map((issue) => [issue.id, issue]))
  const resolved: string[] = []
  const missing = ids.filter((id) => !evidence.some((r) => r.id === id))
  const unavailable = evidence.filter((r) => r.status === 'unavailable')
  for (const row of evidence) {
    if (row.status === 'issue')
      open.set(row.id, { id: row.id, observation: row.observation, fix: row.fix })
    if (row.status === 'pass' && open.delete(row.id)) resolved.push(row.id)
  }
  return {
    source: audit
      ? 'Agent observations plus Slopless pixel analysis and any supplied browser measurements. Capture provenance is unverified.'
      : 'Agent observations only. No measured checks were run.',
    status:
      open.size || audit?.open.length
        ? 'issues'
        : missing.length || unavailable.length
          ? 'incomplete'
          : 'checked',
    passed: evidence.filter((r) => r.status === 'pass').map((r) => r.id),
    missing,
    unavailable,
    resolved,
    snapshot: { task, revision, preserve, open: [...open.values()], ...(audit && { audit }) },
  }
}
