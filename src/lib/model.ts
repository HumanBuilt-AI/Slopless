import { z } from 'zod'

export const projectName = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\u0000-\u001f\u007f]+$/)
export const sourceUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(1000)])
export const noteText = z.string().trim().max(1200)
export const aspects = [
  'Typography',
  'Layout',
  'Color',
  'Imagery',
  'Spacing',
  'Illustration',
] as const
// What a line in a profile is about, in the order the check step lists them.
export const parts = ['Notes', 'Color', 'Type', 'Layout', 'Imagery', 'Mood', 'Details'] as const
export type Part = (typeof parts)[number]
const purposeSchema = z.strictObject({
  focus: z
    .array(z.enum(aspects))
    .max(aspects.length)
    .refine((a) => new Set(a).size === a.length),
  borrow: z.string().trim().max(500),
  avoid: z.string().trim().max(500),
  inspirationOnly: z.boolean(),
})
export type Purpose = z.infer<typeof purposeSchema>
export function purposeLines(p?: Purpose) {
  if (!p) return []
  return [
    p.inspirationOnly && 'Inspiration only · use the idea without recreating the image.',
    p.focus.length > 0 && 'Focus — ' + p.focus.join(', '),
    p.borrow && 'Borrow — ' + p.borrow,
    p.avoid && 'Avoid — ' + p.avoid,
  ].filter((line): line is string => !!line)
}
export const logoVariants = ['Primary', 'Secondary', 'Mark', 'Light', 'Dark'] as const
export const originals = ['png', 'jpg', 'svg', 'webp'] as const
export type Original = (typeof originals)[number]
export const fields = z.object({
  project: projectName,
  title: z.string().trim().min(1).max(100),
  note: noteText,
  purpose: purposeSchema.transform((p) => (purposeLines(p).length ? p : undefined)).optional(),
  source: sourceUrl,
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  description: z.string().trim().max(1600),
  starred: z.boolean(),
  // The designer says this is their brand's own logo. It counts only in this reference's project.
  logo: z.boolean().optional(),
  logoVariant: z.enum(logoVariants).optional(),
  required: z.boolean().optional(),
})
// The text saved when only colors were measured. It says nothing a designer can act on.
export const measuredOnly = (r: { description: string }) =>
  /^(Landscape|Portrait|Square) composition with a \w+ base and a \w+ palette\. \d+% light areas and \d+% dark areas\.$/.test(
    r.description.trim(),
  )
export type Fields = z.infer<typeof fields>
export type Reference = Fields & {
  id: string
  created: string
  colors: string[]
  width: number
  height: number
  method: 'example' | 'visual' | 'local'
  example?: string
  // The uploaded file's own name, kept even when the title changes.
  file?: string
  original?: Original
  // A moving original stored beside the still image.
  clip?: Clip
}
export const clips = ['gif', 'mp4'] as const
export type Clip = (typeof clips)[number]
export const clipTypes: Record<Clip, string> = { gif: 'image/gif', mp4: 'video/mp4' }
export const clipLimit = 25 * 1024 * 1024
export const clipSeconds = 120
// Browsers call every pasted screenshot image.png, so that name says nothing about the picture.
export const uploadName = (name: string) =>
  /^image\.\w+$/i.test(name.trim()) ? '' : name.trim().slice(0, 200)
export function alreadySaved(references: Reference[], project: string, name: string) {
  const file = uploadName(name)
  if (!file) return false
  // References saved before file names were kept only have a title, and were all PNG or JPEG.
  const title = /\.(png|jpe?g)$/i.test(file) && fileTitle(file)
  return references.some(
    (r) =>
      !r.example &&
      same(r.project, project) &&
      (r.file ? same(r.file, file) : !r.clip && !!title && same(r.title, title)),
  )
}
export const fileTitle = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, 100) || 'Untitled'
export type Library = { projects: string[]; references: Reference[] }
export type Invite = { project: string; note: string; source: string }
export const cleanTags = (str: string) => [
  ...new Set(
    str
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ),
]
export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export const isLogo = (r: Reference, project: string) =>
  !!r.logo && !!project && same(r.project, project)
export function unfiledProject(projects: string[], source: string) {
  const name = same(source, 'Unfiled') ? 'Unfiled 2' : 'Unfiled'
  return projects.find((p) => same(p, name)) ?? name
}
export function requireProject(names: string[], name: string) {
  const found = names.find((x) => same(x, name))
  if (!found) throw new Problem(404, 'Project not found. Choose a project from your library.')
  return found
}
