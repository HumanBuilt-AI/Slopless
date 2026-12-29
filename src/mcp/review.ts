import { z } from 'zod'
import {
  designChecks,
  digitalMedium,
  guidelines,
  isStill,
  printMedium,
  socialMedium,
} from '../lib/brief'
import { levels } from './levels'
import { auditState, instructions, stillInstructions } from './guardrails'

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
      'Exercise a difficult state such as an empty result, a very long label or a failed save. Check the recovery path and remove unsupported facts and filler copy.',
  },
]

const wholePiece = {
  id: 'hierarchy',
  advice:
    'Inspect the whole piece at its real proportions. Name the first thing people see, the second, and one detail specific to this subject.',
}
const posterHierarchy = {
  id: 'hierarchy',
  advice:
    wholePiece.advice +
    ' Record how much of the width the main message fills. Raise an issue if photos, empty space or supporting text outweigh it, or if the piece reads as a web page with cards, captioned panels or a numbered row.',
}
const overlap = {
  id: 'overlap',
  advice:
    'Zoom in on every circle, underline, stamp, picture edge and line of type. Name anything that touches or cuts through a letter, and whether the word still reads at once.',
}
const claims =
  ' List every line on the piece that is not in the task. Raise an issue for each claim about the product, the business or who an offer is for that neither the task nor a reference supports. If the brand’s logo was supplied, confirm that the piece uses that file and not a redrawing.'

// Paper has no keyboard, breakpoints or failed saves.
const printPlan = [
  posterHierarchy,
  {
    id: 'distance',
    advice:
      'State the expected viewing distance. View the piece at a matching reduced size, in color and in grayscale. Record whether the main message still reads and which line is lost first.',
  },
  overlap,
  {
    id: 'production',
    advice:
      'Open the print file. Record its trim size, bleed, and distance from the words to the trim edge. Crop marks without bleed are an issue. Record the pixels per inch of each placed image at its printed size, and raise an issue for any that will look soft. Check that type kept its scale in the PDF. Note missing fonts and colors that will shift in CMYK.',
  },
  {
    id: 'facts',
    advice:
      'Compare every name, date, time, price and address with the task and references. Report conflicts between sources, including any with quoted copy, and remove any fact they do not support. A tagline is not a fact. If the task quotes exact copy, confirm that the wording matches and that no other text was added unless the task asked for it.' +
      claims,
  },
]

const digitalPlan = [
  posterHierarchy,
  overlap,
  {
    id: 'export',
    advice:
      'Open the exported file. Record its pixel size and the screen it is for. View it at the size people will see and name the line that is hardest to read.',
  },
  {
    id: 'facts',
    advice:
      'Compare the wording, offer, dates, prices and names with the task and references. If the task quotes exact copy, confirm that it matches and that no other text was added unless the task asked for it.' +
      claims,
  },
]

// Neither does a finished image. The app around it supplies the controls.
const socialPlan = [
  wholePiece,
  {
    id: 'feed',
    advice:
      'View the exported image at about 390px wide, with other posts around it if possible. Record whether the main message reads at a glance and which line is hardest to read.',
  },
  {
    id: 'placement',
    advice:
      'Open the exported file. Record its pixel size and the placement it is for. Check that words, logos and faces clear the profile grid crop and any app controls over the edges. For a carousel, check every slide.',
  },
  {
    id: 'facts',
    advice:
      'Compare the offer, dates, prices, names and handles word for word with the task and references. Report any changed condition and remove invented terms, codes or links.',
  },
]

export function reviewPlan(task: string) {
  if (socialMedium(task)) return socialPlan
  if (printMedium(task)) return printPlan
  if (digitalMedium(task)) return digitalPlan
  const contextual = designChecks(task).filter(
    (g) => !['hierarchy', 'content', 'composition'].includes(g.id),
  )
  // Motion safety still applies when three other topics fill the brief.
  const motion = guidelines.find((g) => g.id === 'motion')
  if (motion?.when.test(task) && !contextual.includes(motion)) contextual.push(motion)
  return [...baseline, ...contextual.map(({ id, advice }) => ({ id, advice }))]
}

const reviewSteps =
  'Inspect the rendered result when possible. Preserve deliberate choices and the user’s requirements. ' +
  'Report concrete observations against each ID with review_design. Mark a check unavailable if you could not do it, and not_applicable with a reason if the piece has nothing for it to test. ' +
  'Only fix issues within the requested scope. After a change inspect again with a new revision and the prior snapshot.'
export const reviewInstructions = instructions + ' ' + reviewSteps
// Sent with each brief and prompt. The server instructions leave it out because some clients cut them short.
const repairSteps =
  'For each issue, try the smallest change that would settle it and compare that render with the original. Keep the change only if it is clearly better. ' +
  'Stop after two rounds of fixes, even if issues remain, unless the user asks for more. A creative loop follows its own approved limits. ' +
  'Finish with a short summary of what changed, what you kept on purpose, what is unresolved and what you could not check. ' +
  'Then ask the user what they think of the result. A passing review or no reply is not approval. Never say the user approved or said something they did not.'
export const instructionsFor = (task: string) =>
  [isStill(task) ? stillInstructions : instructions, reviewSteps, repairSteps].join(' ')

// Every design has something to look at and wording to check, so these can't be skipped.
const required = ['desktop', 'hierarchy', 'facts']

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
  task: task.describe('Original task from the design brief.'),
  revision: revision.describe(
    'Identifier of the inspected render, such as a commit and build number.',
  ),
  evidence: z
    .array(
      z.discriminatedUnion('status', [
        finding.extend({ status: z.literal('issue') }),
        finding
          .omit({ fix: true })
          .extend({ status: z.enum(['pass', 'unavailable', 'not_applicable']) }),
      ]),
    )
    .max(8)
    .describe(
      'One row per check with the observed result or reason inspection was unavailable. Use not_applicable only when the design has nothing for the check to test, and say why. Each issue requires a proposed fix.',
    ),
  preserve: choices
    .optional()
    .describe('Intentional design choices to protect when addressing issues.'),
  previous: snapshot.optional().describe('Unmodified previous result snapshot for a new revision.'),
}

// Agents have read a missing capture as a refusal, so the answer says the review went through.
export function withoutCaptures(args: { strictness?: unknown; intentional?: unknown }) {
  const unused = [args.strictness && 'strictness', args.intentional && 'intentional'].filter(
    Boolean,
  )
  return (
    'None sent, and none needed. This review was accepted from your observations, and Slopless measured nothing.' +
    (unused.length
      ? ' Not used, because it only affects captures: ' + unused.join(' and ') + '.'
      : '') +
    (args.intentional ? ' List choices to protect in preserve instead.' : '')
  )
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
  if (evidence.some((r) => r.status === 'not_applicable' && required.includes(r.id)))
    throw Error(
      'These checks always apply: ' + required.filter((id) => ids.includes(id)).join(', '),
    )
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
    // The agent usually reports on its own work, and a pass here is only its word.
    level: audit ? levels.self + ', partly ' + levels.measured : levels.self,
    source: audit
      ? 'The agent’s own observations, plus pixels Slopless measured in the captures it sent. Slopless cannot confirm where the captures came from.'
      : 'The agent’s own observations. Slopless did not see the design.',
    status:
      open.size || audit?.open.length
        ? 'issues'
        : missing.length || unavailable.length
          ? 'incomplete'
          : 'checked',
    passed: evidence.filter((r) => r.status === 'pass').map((r) => r.id),
    missing,
    unavailable,
    not_applicable: evidence.filter((r) => r.status === 'not_applicable'),
    resolved,
    snapshot: { task, revision, preserve, open: [...open.values()], ...(audit && { audit }) },
  }
}
