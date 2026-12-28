import { cloudHistory } from './history-cloud'
import { issuePass } from './finished'
import { briefBody, type BriefSummary } from './briefs'
import { conflict } from './directions'
import { createClient, isAuthApiError, isAuthSessionMissingError } from '@supabase/supabase-js'
import { z } from 'zod'
import { Problem, clips, originals, fields, type Clip } from './model'
import { linkMinutes, type Store, type LoopStore } from './store'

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
  const path = (id: string, type: 'jpg' | Clip = 'jpg') => user.id + '/' + id + '.' + type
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
    loops:
      !user.is_anonymous && process.env.SUPABASE_SECRET_KEY
        ? loopStore(url, process.env.SUPABASE_SECRET_KEY, user.id)
        : undefined,
    guest: !!user.is_anonymous,
    setupScope: 'hosted-' + user.id,
    async list() {
      const [projects, refs] = await Promise.all([
        db.from('slo_projects').select('name').order('created'),
        db
          .from('slo_refs')
          .select('id,project,meta,created')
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
        .maybeSingle()
      check(error)
      return data ? { ...data.settings, revision: data.revision } : null
    },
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
    async image({ id }) {
      const { data, error } = await bucket.download(path(id))
      check(error)
      return Buffer.from(await data!.arrayBuffer())
    },
    async briefs() {
      const { data, error } = await db
        .from('slo_briefs')
        .select('id,project,title,created,direction:body->>direction,images:body->images')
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
    async links(refs) {
      const own = refs.filter((r) => !r.example)
      const links = new Map<string, string>()
      if (!own.length) return links
      const { data, error } = await bucket.createSignedUrls(
        own.map((r) => path(r.id)),
        linkMinutes * 60,
      )
      check(error)
      data!.forEach(({ signedUrl }, i) => signedUrl && links.set(own[i].id, signedUrl))
      return links
    },
    async markUsed() {
      const { error } = await db.rpc('slo_agent_used')
      if (error) console.warn('Slopless agent use not recorded', error.code)
    },
    async markBrief(project) {
      const { error } = await db.rpc('slo_agent_brief', { for_project: project || null })
      if (error) console.warn('Slopless agent brief not recorded', error.code)
    },
    async issue(digest, data) {
      check((await db.from('slo_tickets').delete().lt('expires', Date.now())).error)
      check((await db.from('slo_tickets').insert({ digest, ...data })).error)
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
