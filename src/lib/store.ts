import type { CreativeHistory, HistoryUpdate } from './creative-history'
import type { Finished } from './finished'
import type { FileCheckRequest } from './file-check-pass'
import type { Pixels } from './pixels'
import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { type Invite, type Library, type Reference, Problem } from './model'
import type { BriefInput, BriefSummary, SavedBrief } from './briefs'
import type { Settings } from './directions'
export type Ticket = Invite & { expires: number }
export interface LoopStore {
  current(): Promise<{ revision: string; state: unknown } | null>
  // A null expected revision means insert. A competing writer must lose.
  swap(
    expected: string | null,
    revision: string,
    state: object,
    history?: HistoryUpdate,
  ): Promise<boolean>
}
export interface Store {
  readonly loops?: LoopStore
  readonly history?: CreativeHistory
  // Signs a short-lived pass that lets an agent upload one finished piece to history.
  finishedPass?(piece: Finished): string
  // Signs a short-lived pass that lets an agent have one exported file measured.
  fileCheckPass?(request: FileCheckRequest): string
  // Reads back what Slopless measured in a render the agent uploaded with that pass.
  readCapture?(code: string): Pixels
  readonly generationOwner?: string
  readonly guest?: boolean
  readonly kind: 'local' | 'hosted'
  readonly setupScope?: string
  list(): Promise<Library>
  settings(): Promise<unknown>
  saveSettings(settings: Settings): Promise<void>
  changeProject(
    project: string,
    rename: string | null,
    moveTo: string | null,
    options?: { keep?: boolean; confirmedIds?: string[] },
  ): Promise<void>
  addProject(name: string): Promise<void>
  create(ref: Reference, bytes: Buffer, clip?: Buffer, original?: Buffer): Promise<void>
  original?(ref: Reference): Promise<Buffer>
  update(ref: Reference): Promise<void>
  remove(ref: Reference): Promise<void>
  image(ref: Reference): Promise<Buffer>
  // Null until the hosted database has the slo_briefs migration.
  briefs(): Promise<BriefSummary[] | null>
  brief(id: string): Promise<SavedBrief>
  // Saving the same ID again replaces the text and keeps the original date.
  saveBrief(brief: BriefInput): Promise<SavedBrief>
  renameBrief(id: string, title: string): Promise<void>
  removeBrief(id: string): Promise<void>
  // Local libraries only. Hosted clips go straight between the browser and private storage.
  clip?(ref: Reference): Promise<Buffer>
  // Hosted libraries only. Temporary addresses for the stored images, by reference ID.
  links?(refs: Reference[]): Promise<Map<string, string>>
  // Hosted agents only. Notes when this sign-in last made a request.
  markUsed?(): Promise<void>
  // Hosted agents only. Notes the latest brief this sign-in pulled. No project is an empty name.
  markBrief?(project: string): Promise<void>
  issue(hash: string, data: Ticket): Promise<void>
  lookup(hash: string, consume: boolean): Promise<Ticket | null>
  cleanImages?: () => Promise<boolean>
  clearExamples?: () => void
  key?: (change: 'state' | 'create' | 'revoke') => string | boolean
}
export const linkMinutes = 60
export const secret = () => randomBytes(32).toString('base64url')
export const digest = (key: string) => createHash('sha256').update(key).digest('hex')
export const demoImage = (key: string) =>
  readFile(path.join(process.cwd(), 'public', 'examples', key + '.jpg'))
export async function invite(store: Store, data: Invite) {
  const key = secret()
  await store.issue(digest(key), { ...data, expires: Date.now() + 15 * 60 * 1000 })
  return key
}
export async function ticket(store: Store, key: string, consume = false) {
  const link = await store.lookup(digest(key), consume)
  if (!link || link.expires <= Date.now())
    throw new Problem(410, 'This upload link has expired or was already used.')
  return link
}
