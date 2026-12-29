import { z } from 'zod'
import { sheet } from './portable'
import { isLogo, same, type Reference } from './model'
import { finishedLimit } from './finished'
import { checkExpiry, openPass, sealPass, uploadMinutes } from './pass'

export const fileCheckLimit = finishedLimit
const purpose = 'slopless-file-check'
const pixels = z.number().positive()
const size = z.object({ width: pixels, height: pixels })
const logo = size.extend({
  // Files with the same name in the same project that aren't marked as the logo.
  twins: z.array(size).max(4),
  // The saved original is an SVG, and the pixels describe its preview.
  vector: z.literal(true).optional(),
})
export type LogoFile = z.infer<typeof logo>
// Everything the check needs travels in the pass, so the upload never opens the library.
const passSchema = z.object({
  task: z.string(),
  logos: z.array(logo).max(4),
  expires: z.number(),
})
export type FileCheckRequest = Pick<z.infer<typeof passSchema>, 'task' | 'logos'>
export const issueFileCheck = (request: FileCheckRequest, secret: string) =>
  sealPass(purpose, { ...request, expires: Date.now() + uploadMinutes * 60_000 }, secret)
export function readFileCheck(token: string, secret: string): FileCheckRequest {
  const pass = passSchema.parse(openPass(purpose, token, secret))
  checkExpiry(pass.expires)
  return pass
}

export function markedLogos(references: Reference[], project: string): LogoFile[] {
  return references
    .filter((r) => isLogo(r, project) && !sheet(r) && !r.purpose?.inspirationOnly && r.width)
    .slice(0, 4)
    .map(({ title, width, height, original }) => ({
      width,
      height,
      twins: references
        .filter((r) => same(r.project, project) && same(r.title, title) && !r.logo && r.width)
        .slice(0, 4)
        .map(({ width, height }) => ({ width, height })),
      ...(original === 'svg' && { vector: true as const }),
    }))
}
