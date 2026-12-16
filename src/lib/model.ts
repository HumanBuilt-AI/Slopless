import { z } from 'zod'

export const projectName = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\u0000-\u001f\u007f]+$/)
export const sourceUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(1000)])
export const noteText = z.string().trim().max(1200)
export const fields = z.object({
  project: projectName,
  title: z.string().trim().min(1).max(100),
  note: noteText,
  source: sourceUrl,
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  description: z.string().trim().max(1600),
  starred: z.boolean(),
})
export type Fields = z.infer<typeof fields>
export type Reference = Fields & {
  id: string
  created: string
  colors: string[]
  width: number
  height: number
  method: 'example' | 'visual' | 'local'
  example?: string
}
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
export function requireProject(names: string[], name: string) {
  const found = names.find((x) => same(x, name))
  if (!found) throw new Problem(404, 'Project not found. Choose a project from your library.')
  return found
}
