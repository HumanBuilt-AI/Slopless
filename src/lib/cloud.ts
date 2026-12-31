import { cloudHistory } from './history-cloud'
import { issuePass } from './finished'
import { issueFileCheck, openCapture } from './file-check-pass'
import { briefBody, type BriefSummary } from './briefs'
import { conflict } from './directions'
import {
  createClient,
  isAuthApiError,
  isAuthSessionMissingError,
  type SupabaseClient,
} from '@supabase/supabase-js'
import { z } from 'zod'
import { Problem, clips, originals, fields, type Clip } from './model'
import { digest, linkMinutes, type Store, type LoopStore } from './store'

const metadata = fields.omit({ project: true }).extend({
  width: z.number(),
  height: z.number(),
  colors: z.array(z.string().regex(/^#[A-F0-9]{6}$/)),
  method: z.enum(['local', 'visual']),
  file: z.string().max(200).optional(),
  clip: z.enum(clips).optional(),
  original: z.enum(originals).optional(),
})
function check(error: { message: string; code?: string } | null) {
  if (error?.code === '23505') throw new Problem(409, 'That name is already in use.')
  if (error)
    throw new Problem(502, 'Storage request failed. Check the Supabase configuration or try again.')
}
// Agents treat a 401 as a lost sign-in and register again. Only answer with one when the Auth server
// rejected the token, not when it was busy or unreachable.
function rejected(error: unknown) {
  return (
    isAuthSessionMissingError(error) ||
    (isAuthApiError(error) && error.status < 500 && ![408, 429].includes(error.status))
  )
}
export const retryDelay = 300
export async function verifiedSession(url: string, key: string, token: string, mcp: boolean) {
  const db = createClient(url, key, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  let result = await db.auth.getUser(token)
  if (result.error && !rejected(result.error)) {
    await new Promise((resolve) => setTimeout(resolve, retryDelay))
    result = await db.auth.getUser(token)
  }
  const {
    data: { user },
    error,
  } = result
  if (error) {
    const signedOut = rejected(error)
    // The status and code explain a dropped agent. Never log the token or the account.
    console.warn(
      signedOut ? 'Slopless sign-in rejected' : 'Slopless sign-in check unavailable',
      JSON.stringify({ agent: mcp, status: error.status, code: error.code }),
    )
    if (!signedOut)
      throw new Problem(503, 'Slopless could not check your sign-in. Try again in a moment.')
  }
  if (!user || (user.is_anonymous && mcp)) throw new Problem(401, 'Sign in to Slopless.')
  // Only inspect claims after verification by this project's Auth server.
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
  if (
    claims.sub !== user.id ||
    claims.iss !== url + '/auth/v1' ||
    Boolean(claims.client_id) !== mcp
  )
    throw new Problem(401, 'Use a valid Slopless connection.')
  if (user.is_anonymous || claims.is_anonymous) {
    if (mcp || !user.is_anonymous || claims.is_anonymous !== true)
      throw new Problem(401, 'Sign in to Slopless.')
    const { data, error } = await db.rpc('slo_guest_active')
    if (error || data !== true)
      throw new Problem(403, 'Guest access ended. Refresh to enter a new code.')
  }
  return { db, user, claims }
}
// The authenticated library client cannot edit budget records. Bind this narrow
// server-side adapter to the verified owner, never an ID from tool arguments.
function loopStore(url: string, key: string, owner: string): LoopStore {
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const table = () => admin.from('slo_creative_loops')
  return {
    async current() {
      const { data, error } = await table()
        .select('revision,state')
        .eq('owner', owner)
        .maybeSingle()
      check(error)
      return data
    },
    async swap(expected, revision, state, history) {
      const payload = history ? { revision, state, history_write: history } : { revision, state }
      if (expected === null) {
        const { error } = await table().insert({ owner, ...payload })
        if (error?.code === '23505') return false
        check(error)
        return true
      }
      const { data, error } = await table()
        .update(payload)
        .eq('owner', owner)
        .eq('revision', expected)
        .select('revision')
        .maybeSingle()
      check(error)
      return !!data
    },
  }
}
const imagePath = (owner: string, id: string, type: 'jpg' | Clip = 'jpg') =>
  owner + '/' + id + '.' + type
// What a brief needs from one library. Every query names the owner, because the connection key
// client below isn't limited by row level security.
function ownedLibrary(
  db: SupabaseClient,
  owner: string,
): Pick<Store, 'list' | 'settings' | 'image' | 'issue'> & Required<Pick<Store, 'links'>> {
  const bucket = db.storage.from('slopless')
  return {
    async list() {
      const [projects, refs] = await Promise.all([
        db.from('slo_projects').select('name').eq('owner', owner).order('created'),
        db
          .from('slo_refs')
          .select('id,project,meta,created')
          .eq('owner', owner)
          .order('created', { ascending: false }),
      ])
      check(projects.error)
      check(refs.error)
      return {
        projects: projects.data!.map((p) => p.name as string),
        references: refs.data!.map((r) => ({
          ...metadata.parse(r.meta),
          id: r.id,
          project: r.project,
          created: r.created,
        })),
      }
    },
    async settings() {
      const { data, error } = await db
        .from('slo_directions')
        .select('settings,revision')
        .eq('owner', owner)
        .maybeSingle()
      check(error)
      return data ? { ...data.settings, revision: data.revision } : null
    },
    async image({ id }) {
      const { data, error } = await bucket.download(imagePath(owner, z.uuid().parse(id)))
      check(error)
      return Buffer.from(await data!.arrayBuffer())
    },
    async links(refs) {
      const own = refs.filter((r) => !r.example)
      const links = new Map<string, string>()
      if (!own.length) return links
      const { data, error } = await bucket.createSignedUrls(
        own.map((r) => imagePath(owner, r.id)),
        linkMinutes * 60,
      )
      check(error)
      data!.forEach(({ signedUrl }, i) => signedUrl && links.set(own[i].id, signedUrl))
      return links
    },
    async issue(digest, data) {
      const tickets = () => db.from('slo_tickets')
      check((await tickets().delete().eq('owner', owner).lt('expires', Date.now())).error)
      check((await tickets().insert({ ...data, digest, owner })).error)
    },
  }
}
export async function cloudStore(
  url: string,
  key: string,
  token: string,
  mcp: boolean,
): Promise<Store> {
  const { db, user } = await verifiedSession(url, key, token, mcp)
  const bucket = db.storage.from('slopless')
  const source = db.storage.from('slopless-originals')
  const retain = !mcp && !user.is_anonymous && process.env.SLOPLESS_ORIGINALS === '1'
  const sourcePath = (id: string) => user.id + '/' + z.uuid().parse(id) + '.bin'
  const path = (id: string, type?: Clip) => imagePath(user.id, id, type)
  // Removing a name that was never stored is harmless.
  const files = (id: string) => [path(id), ...clips.map((type) => path(id, type))]
  // The Storage API runs after the database transaction. Retry pending files on the next library load.
  async function cleanImages() {
    const { data, error } = await db.from('slo_pending_images').select('id').limit(301)
    check(error)
    if (!data?.length) return false
    const ids = data.slice(0, 300).map((row) => row.id as string)
    if (retain) check((await source.remove(ids.map(sourcePath))).error)
    check((await bucket.remove(ids.flatMap(files))).error)
    check((await db.from('slo_pending_images').delete().in('id', ids)).error)
    return data.length > ids.length
  }
  const secretKey = process.env.SUPABASE_SECRET_KEY
  return {
    ...ownedLibrary(db, user.id),
    cleanImages,
    kind: 'hosted',
    generationOwner: mcp && !user.is_anonymous ? user.id : undefined,
    history:
      !user.is_anonymous && process.env.SUPABASE_SECRET_KEY
        ? cloudHistory(url, process.env.SUPABASE_SECRET_KEY, user.id)
        : undefined,
    finishedPass:
      mcp && !user.is_anonymous && secretKey
        ? (piece) => issuePass(user.id, piece, secretKey)
        : undefined,
    fileCheckPass:
      mcp && !user.is_anonymous && secretKey
        ? (request) => issueFileCheck(request, secretKey)
        : undefined,
    readCapture:
      mcp && !user.is_anonymous && secretKey ? (code) => openCapture(code, secretKey) : undefined,
    loops:
      !user.is_anonymous && process.env.SUPABASE_SECRET_KEY
        ? loopStore(url, process.env.SUPABASE_SECRET_KEY, user.id)
        : undefined,
    guest: !!user.is_anonymous,
    setupScope: 'hosted-' + user.id,
    async saveSettings(settings) {
      const revision = settings.revision
      const table = db.from('slo_directions')
      const { data, error } = await (
        revision === 1
          ? table.insert({ settings, revision })
          : table
              .update({ settings, revision })
              .eq('owner', user.id)
              .eq('revision', revision - 1)
      )
        .select('revision')
        .maybeSingle()
      if (error?.code === '23505') throw conflict()
      check(error)
      if (!data) throw conflict()
    },
    async addProject(name) {
      check((await db.from('slo_projects').insert({ name })).error)
    },
    async changeProject(project, rename, moveTo, { keep, confirmedIds } = {}) {
      const { error } = await db.rpc('slo_change_project', {
        original: project,
        new_name: rename,
        move_to: moveTo,
        keep_refs: !!keep,
        confirmed_ids: confirmedIds ?? null,
      })
      if (error?.code === 'P0001' || error?.code === '23503')
        throw new Problem(
          409,
          'This project changed. Reload and review its references before trying again.',
        )
      check(error)
    },
    async create({ id, project, ...meta }, bytes, _clip, original) {
      if (meta.clip && !(await bucket.exists(path(id, meta.clip))).data)
        throw new Problem(409, 'The video did not finish uploading. Try again.')
      check((await bucket.upload(path(id), bytes, { contentType: 'image/jpeg' })).error)
      let uploaded = false
      try {
        if (original && retain) {
          check(
            (
              await source.upload(sourcePath(id), original, {
                contentType: 'application/octet-stream',
              })
            ).error,
          )
          uploaded = true
        }
        check((await db.from('slo_refs').insert({ id, project, meta: metadata.parse(meta) })).error)
      } catch (error) {
        await bucket.remove([path(id)])
        if (uploaded) await source.remove([sourcePath(id)])
        throw error
      }
    },
    async update({ id, project, ...meta }) {
      check(
        (
          await db
            .from('slo_refs')
            .update({ project, meta: metadata.parse(meta) })
            .eq('id', id)
            .select('id')
            .single()
        ).error,
      )
    },
    original: retain
      ? async ({ id }) => {
          const { data, error } = await source.download(sourcePath(id))
          check(error)
          return Buffer.from(await data!.arrayBuffer())
        }
      : undefined,
    async remove({ id, original }) {
      if (original) check((await source.remove([sourcePath(id)])).error)
      check((await bucket.remove(files(id))).error)
      check((await db.from('slo_refs').delete().eq('id', id)).error)
    },
    async briefs() {
      const { data, error } = await db
        .from('slo_briefs')
        .select(
          'id,project,title,created,direction:body->>direction,images:body->images,source:body->portable->studio->source',
        )
        .order('created', { ascending: false })
      // Slopless keeps working, without saved briefs, until the migration is applied.
      if (error && ['PGRST205', '42P01'].includes(error.code)) return null
      check(error)
      return data as BriefSummary[]
    },
    async brief(id) {
      const { data, error } = await db
        .from('slo_briefs')
        .select('id,project,title,created,body')
        .eq('id', id)
        .maybeSingle()
      check(error)
      if (!data) throw new Problem(404, 'This brief no longer exists.')
      const { body, ...row } = data
      return { ...row, ...briefBody.parse(body) }
    },
    async saveBrief(brief) {
      const { id, project, title } = brief
      const { data, error } = await db
        .from('slo_briefs')
        .upsert(
          { owner: user.id, id, project, title, body: briefBody.parse(brief) },
          { onConflict: 'owner,id' },
        )
        .select('created')
        .single()
      check(error)
      return { ...brief, created: data!.created }
    },
    async renameBrief(id, title) {
      const { data, error } = await db
        .from('slo_briefs')
        .update({ title })
        .eq('id', id)
        .select('id')
        .maybeSingle()
      check(error)
      if (!data) throw new Problem(404, 'This brief no longer exists.')
    },
    async removeBrief(id) {
      check((await db.from('slo_briefs').delete().eq('id', id)).error)
    },
    async markUsed() {
      const { error } = await db.rpc('slo_agent_used')
      if (error) console.warn('Slopless agent use not recorded', error.code)
    },
    async markBrief(project) {
      const { error } = await db.rpc('slo_agent_brief', { for_project: project || null })
      if (error) console.warn('Slopless agent brief not recorded', error.code)
    },
    async lookup(hash, consume) {
      const table = db.from('slo_tickets'),
        cols = 'note,source,project,expires'
      const { data, error } = await (
        consume
          ? table.delete().eq('digest', hash).select(cols)
          : table.select(cols).eq('digest', hash)
      ).maybeSingle()
      check(error)
      return data
    },
  }
}

// An agent with a connection key instead of a browser sign-in. It can read the library, prepare
// upload links and have a finished file measured. Paid artwork, creative loops, Work and every other change need a sign-in.
export async function keyStore(url: string, secretKey: string, key: string): Promise<Store> {
  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error } = await admin
    .from('slo_agent_keys')
    .select('id,owner,last_used')
    .eq('digest', digest(key))
    .maybeSingle()
  // Never log the key, its digest or the account.
  if (error) {
    console.warn('Slopless connection key check unavailable', error.code)
    throw new Problem(503, 'Slopless could not check your connection key. Try again in a moment.')
  }
  if (!data)
    throw new Problem(
      401,
      'This Slopless connection key was revoked or is incomplete. Create a new one under AI tools in Slopless.',
    )
  const owner = z.uuid().parse(data.owner)
  const stamp = async (change: object) => {
    const { error } = await admin
      .from('slo_agent_keys')
      .update({ last_used: new Date().toISOString(), ...change })
      .eq('id', data.id)
      .eq('owner', owner)
    if (error) console.warn('Slopless connection key use not recorded', error.code)
  }
  const refuse = async (): Promise<never> => {
    throw new Problem(403, 'A connection key can only read your library.')
  }
  return {
    ...ownedLibrary(admin, owner),
    kind: 'hosted',
    setupScope: 'hosted-' + owner,
    fileCheckPass: (request) => issueFileCheck(request, secretKey),
    readCapture: (code) => openCapture(code, secretKey),
    async markUsed() {
      if (Date.now() - (Date.parse(data.last_used) || 0) > 60_000) await stamp({})
    },
    async markBrief(name) {
      const { data: project } = await admin
        .from('slo_projects')
        .select('name')
        .eq('owner', owner)
        .eq('name', name)
        .maybeSingle()
      await stamp({ last_brief: new Date().toISOString(), brief_project: project?.name ?? null })
    },
    saveSettings: refuse,
    changeProject: refuse,
    addProject: refuse,
    create: refuse,
    update: refuse,
    remove: refuse,
    briefs: refuse,
    brief: refuse,
    saveBrief: refuse,
    renameBrief: refuse,
    removeBrief: refuse,
    lookup: refuse,
  }
}

// Dedicated worker, no browser session or OAuth token. Only load named files
// from the owner's folder after the job's approved reference list is checked.
export function cloudWorker(url: string, key: string, id: string) {
  const owner = z.uuid().parse(id)
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return {
    owner,
    loops: loopStore(url, key, owner),
    history: cloudHistory(url, key, owner),
    async image(ref: string) {
      const { data, error } = await admin.storage
        .from('slopless')
        .download(owner + '/' + z.uuid().parse(ref) + '.jpg')
      if (error || !data) throw Error('Reference unavailable.')
      return Buffer.from(await data.arrayBuffer())
    },
  }
}
