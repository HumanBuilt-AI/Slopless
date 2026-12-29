import { z } from 'zod'
import { sheet } from './portable'
import { isLogo, Problem, same, type Reference } from './model'
import { finishedLimit } from './finished'
import { checkExpiry, openPass, sealPass, uploadMinutes } from './pass'
import type { Pixels } from './pixels'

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

// What Slopless measured in an uploaded render, signed so an agent can hand it to review_design
// without pasting the image. Kept short because the agent has to copy it.
const capturePurpose = 'slopless-capture'
const captureMinutes = 60
const share = z.number().min(0).max(100)
const swatch = z.tuple([z.string().regex(/^#[a-f0-9]{6}$/), share])
const captureSchema = z.tuple([
  z.number(),
  z.boolean(),
  z.tuple([share, share, share]),
  z.tuple([share, share, share, share]),
  z.array(swatch).max(3),
])
export function sealCapture({ blank, color, edge_share }: Pixels, secret: string) {
  const { light, dark, blue, violet, dominant } = color
  const reading: z.infer<typeof captureSchema> = [
    Date.now() + captureMinutes * 60_000,
    blank,
    edge_share as [number, number, number],
    [light, dark, blue, violet],
    dominant.map((d) => [d.swatch, d.percent]),
  ]
  return sealPass(capturePurpose, reading, secret)
}
export function openCapture(code: string, secret: string): Pixels {
  let opened: unknown
  try {
    opened = openPass(capturePurpose, code, secret)
  } catch {
    throw new Problem(
      403,
      'This capture_code is not valid. Copy it exactly, or upload the render again.',
    )
  }
  const [expires, blank, edge_share, [light, dark, blue, violet], dominant] =
    captureSchema.parse(opened)
  if (expires <= Date.now())
    throw new Problem(410, 'This capture_code has expired. Upload the render again.')
  return {
    blank,
    edge_share,
    color: {
      dominant: dominant.map(([swatch, percent]) => ({ swatch, percent })),
      light,
      dark,
      blue,
      violet,
    },
  }
}
