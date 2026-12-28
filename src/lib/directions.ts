import { gutCheckSchema, gutEvidenceSchema } from './gut-check'
import { z } from 'zod'
import { aspects, type Library, parts, projectName, Problem, same } from './model'
import { examples } from './examples'
import colors from './example-colors.json'

export { aspects }
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
export const approvedDecisions = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(180)
      .regex(/^[^\r\n]+$/),
  )
  .max(8)
  .refine((lines) => new Set(lines.map((line) => line.toLowerCase())).size === lines.length)
export const learnedLimit = 16
export const learnedLength = 200
// Lines a person checked while spinning up a profile, each with the references it came from.
const learned = z.object({
  part: z.enum(parts),
  text: z
    .string()
    .trim()
    .min(1)
    .max(learnedLength)
    .regex(/^[^\r\n]+$/),
  from: z.array(id).max(12),
})
export type Learned = z.infer<typeof learned>
const direction = z.object({
  id,
  name: projectName,
  prefer: z.string().trim().max(800),
  avoid: z.string().trim().max(500),
  decisions: approvedDecisions.optional(),
  learned: z.array(learned).max(learnedLimit).optional(),
  picks: z.array(z.object({ id, focus: z.array(z.enum(aspects)).max(aspects.length) })).max(12),
})
export const settingsSchema = z.object({
  gutCheck: gutCheckSchema.optional(),
  // Kept outside the tally, and dropped if unreadable, so it can never lock someone out.
  gutEvidence: gutEvidenceSchema.optional().catch(undefined),
  revision: z.number().int().min(0).max(2147483646),
  directions: z.array(direction).min(1).max(32),
  defaultId: id,
  assignments: z
    .array(
      z.object({
        project: projectName,
        directionId: id.optional(),
        guidelines: z.string().trim().max(12000).optional(),
      }),
    )
    .max(1000),
})
export type Settings = z.infer<typeof settingsSchema>
export type Direction = z.infer<typeof direction>
// Every library starts with this one. It was called Master at first, and saved settings, briefs
// and prompts may still say so.
const houseStyle = 'House style'
const oldName = 'Master'
export function initialSettings(): Settings {
  return {
    revision: 0,
    defaultId: 'master',
    assignments: [],
    directions: [{ id: 'master', name: houseStyle, prefer: '', avoid: '', picks: [] }],
  }
}
// These are public, read-only examples. An edited library copy has its own ID.
export const starters = examples().references.map((r) => ({
  ...r,
  id: 'starter-' + r.example,
  colors: colors[r.example as keyof typeof colors],
  project: 'Starter designs',
}))
export function optionsFor(library: Library) {
  return [
    ...library.references,
    ...starters.filter((s) => !library.references.some((r) => r.example === s.example)),
  ]
}
export function currentSettings(raw: unknown, library: Library): Settings {
  if (!raw) return initialSettings()
  const s = settingsSchema.parse(raw)
  const valid = new Set(optionsFor(library).map((r) => r.id))
  const taken = s.directions.some((d) => same(d.name, houseStyle))
  const name = (d: Direction) =>
    d.id === 'master' && d.name === oldName && !taken ? houseStyle : d.name
  return {
    ...s,
    assignments: s.assignments.filter((a) => library.projects.includes(a.project)),
    directions: s.directions.map((d) => ({
      ...d,
      name: name(d),
      picks: d.picks.filter((p) => valid.has(p.id)),
      // A checked line outlives its images. Only the evidence goes.
      ...(d.learned && {
        learned: d.learned.map((l) => ({ ...l, from: l.from.filter((id) => valid.has(id)) })),
      }),
    })),
  }
}
export function validateSettings(raw: unknown, library: Library): Settings {
  const s = settingsSchema.parse(raw)
  const ids = new Set(s.directions.map((d) => d.id))
  if (ids.size !== s.directions.length || !ids.has(s.defaultId))
    throw new Problem(422, 'Choose one default direction.')
  if (new Set(s.directions.map((d) => d.name.toLowerCase())).size !== ids.size)
    throw new Problem(409, 'Choose a different name. A direction with this name already exists.')
  if (
    new Set(s.assignments.map((a) => a.project)).size !== s.assignments.length ||
    s.assignments.some(
      (a) =>
        (a.directionId ? !ids.has(a.directionId) : !a.guidelines) ||
        !library.projects.includes(a.project),
    )
  )
    throw new Problem(422, 'Choose one direction per project.')
  const valid = new Set(optionsFor(library).map((r) => r.id))
  for (const d of s.directions) {
    if (
      d.picks.length !== new Set(d.picks.map((p) => p.id)).size ||
      d.picks.some((p) => !valid.has(p.id))
    )
      throw new Problem(422, 'Select distinct, available references.')
    if (d.learned?.some((l) => l.from.some((id) => !valid.has(id))))
      throw new Problem(422, 'A reference behind this direction is gone. Reload and try again.')
  }
  return s
}
export function findDirection({ directions }: Settings, name: string) {
  return (
    directions.find((d) => same(d.name, name)) ??
    (same(name, oldName)
      ? directions.find((d) => d.id === 'master' && d.name === houseStyle)
      : undefined)
  )
}
export function resolveDirection(s: Settings, project: string, override?: string) {
  const assigned = s.assignments.find((a) => same(a.project, project))
  const direction = override
    ? findDirection(s, override)
    : s.directions.find((d) => d.id === (assigned?.directionId || s.defaultId))
  if (!direction)
    throw new Problem(
      404,
      'Choose a direction from ' + JSON.stringify(s.directions.map((d) => d.name)),
    )
  return {
    direction,
    origin: override
      ? 'One-time choice'
      : assigned?.directionId
        ? 'Project setting'
        : 'Workspace default',
  }
}
export const conflict = () =>
  new Problem(409, 'Your directions changed elsewhere. Reload the page before saving again.')
