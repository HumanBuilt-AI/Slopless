import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { z } from 'zod'
import { parentSchema, hasImage, type CreativeHistory, type HistoryStart } from './creative-history'
import { noteText, projectName, Problem } from './model'
import { checkExpiry, openPass, sealPass, uploadMinutes } from './pass'
export { uploadMinutes }

// Finished work, such as type set over a generated image, is made outside Slopless.
export const finishedFields = z.strictObject({
  task: z.string().trim().min(1).max(1500),
  project: z.union([z.literal(''), projectName]).default(''),
  note: noteText.default(''),
  parent: parentSchema.optional(),
})
export type Finished = z.infer<typeof finishedFields>
export const finishedLimit = 4_194_304
const purpose = 'slopless-finished-piece'

// Signed instead of stored. The session ID inside makes the link single use.
const passSchema = finishedFields.extend({
  owner: z.string().min(1),
  id: z.uuid(),
  expires: z.number(),
})
type Pass = z.infer<typeof passSchema>
export function issuePass(owner: string, piece: Finished, secret: string) {
  const pass: Pass = {
    ...piece,
    owner,
    id: randomUUID(),
    expires: Date.now() + uploadMinutes * 60_000,
  }
  return sealPass(purpose, pass, secret)
}
export function readPass(token: string, secret: string): Pass {
  const pass = passSchema.parse(openPass(purpose, token, secret))
  checkExpiry(pass.expires)
  return pass
}

export async function checkParent(db: CreativeHistory, parent: Finished['parent']) {
  if (!parent) return
  const session = await db.get(parent.loop_id)
  if (!session || !hasImage(session, parent.attempt))
    throw new Problem(422, 'Choose a saved attempt from this account.')
}

async function encode(bytes: Buffer) {
  try {
    const { format } = await sharp(bytes).metadata()
    if (!['png', 'jpeg', 'webp'].includes(format)) throw Error('Unsupported')
    const data = await sharp(bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 92 })
      .toBuffer()
    return data.toString('base64')
  } catch {
    throw new Problem(422, 'Choose a valid PNG, JPEG or WebP image.')
  }
}

export async function saveFinished(
  db: CreativeHistory,
  piece: Finished,
  bytes: Buffer,
  id: string = randomUUID(),
) {
  if (!bytes.length || bytes.length > finishedLimit)
    throw new Problem(413, 'Choose an image up to 4 MB.')
  await checkParent(db, piece.parent)
  const image = await encode(bytes)
  // The hosted database refuses larger rows.
  if (image.length > 4_000_000) throw new Problem(413, 'Choose a smaller image.')
  const created = Date.now()
  const { task, project, note, parent } = piece
  const start: HistoryStart = {
    task,
    project,
    parent,
    note,
    direction: '',
    text: '',
    references: [],
    provider: 'upload',
    concepts: 1,
    target: 0,
    max_calls: 1,
    brief_id: '',
    created,
    expires: created,
  }
  if (!(await db.add(id, start, image)))
    throw new Problem(409, 'This piece was already saved. Ask for a new upload pass.')
  return { id }
}
