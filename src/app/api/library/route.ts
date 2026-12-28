import { preflight, profile } from '@/lib/spending'
import { historyRequest } from '@/lib/creative-history'
import { finishedFields, saveFinished } from '@/lib/finished'
import { searchImages, webPreview } from '@/lib/web-images'
import { searchArt, artwork } from '@/lib/discovery'
import { addExamples, addGutChanges, gutChangesSchema, gutCheckSchema } from '@/lib/gut-check'
import { conflict, currentSettings, validateSettings } from '@/lib/directions'
import { briefInput, briefTitle, summarize } from '@/lib/briefs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { access, failure } from '@/lib/server'
import { originalFormat } from '@/lib/original'
import { ticket } from '@/lib/store'
import { describe, describeSaved } from '@/lib/images'
import {
  alreadySaved,
  clipLimit,
  clips,
  clipTypes,
  fields,
  measuredOnly,
  projectName,
  requireProject,
  same,
  unfiledProject,
  uploadName,
  Problem,
  type Reference,
} from '@/lib/model'

export const runtime = 'nodejs'
export const maxDuration = 60
// Hosted previews can share the production database. A v1 server cannot read a v2 round.
const gutPreview = process.env.VERCEL_ENV === 'preview'
const json = (value: unknown) => Response.json(value, { headers: { 'Cache-Control': 'no-store' } })
async function readClip(file: FormDataEntryValue | null, type: (typeof clips)[number]) {
  if (!(file instanceof File) || !file.size || file.size > clipLimit)
    throw new Problem(422, 'Choose a GIF or MP4 up to 25 MB.')
  const bytes = Buffer.from(await file.arrayBuffer())
  const valid =
    type === 'gif'
      ? bytes.toString('latin1', 0, 4) === 'GIF8'
      : bytes.toString('latin1', 4, 8) === 'ftyp'
  if (!valid) throw new Problem(422, 'Choose a valid GIF or MP4.')
  return bytes
}
function find(refs: Reference[], id: string) {
  const ref = refs.find((r) => r.id === id)
  if (!ref) throw new Problem(404, 'No such reference.')
  return ref
}
export async function GET(req: Request) {
  try {
    const store = await access(req)
    const query = new URL(req.url).searchParams
    if (query.has('webPreview')) return await webPreview(query.get('webPreview'))
    if (query.has('artwork'))
      return await artwork(
        z
          .string()
          .regex(/^[1-9][0-9]{0,9}$/)
          .parse(query.get('artwork')),
      )
    const saved = query.get('brief')
    if (saved) return json(await store.brief(z.uuid().parse(saved)))
    const library = await store.list()
    const asset = query.get('asset')
    if (asset) {
      const ref = find(library.references, asset)
      if (ref.project !== query.get('project'))
        throw new Problem(409, 'Reference moved. Rebuild the brief.')
      const original = query.get('original')
      if (original && (!store.original || original !== ref.original))
        throw new Problem(404, 'Original unavailable.')
      const bytes = original ? await store.original!(ref) : await store.image(ref)
      if ((await originalFormat(bytes)) !== (original || 'jpg'))
        throw new Problem(422, 'File format changed.')
      return new Response(new Uint8Array(bytes), {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': 'attachment',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        },
      })
    }
    const image = query.get('image')
    if (image) {
      const bytes = await store.image(find(library.references, image))
      return new Response(new Uint8Array(bytes), {
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' },
      })
    }
    const clip = query.get('clip')
    if (clip) {
      const ref = find(library.references, clip)
      if (!ref.clip || !store.clip) throw new Problem(404, 'Video unavailable.')
      return new Response(new Uint8Array(await store.clip(ref)), {
        headers: { 'Content-Type': clipTypes[ref.clip], 'Cache-Control': 'private, no-store' },
      })
    }
    await store.cleanImages?.().catch(() => console.warn('Project image cleanup pending'))
    return json({
      ...library,
      briefs: await store.briefs(),
      settings: currentSettings(await store.settings(), library),
      gutPreview,
      setupScope: store.setupScope,
      retainsOriginals: !!store.original,
      vision:
        !store.guest &&
        Boolean(process.env.OPENAI_API_KEY) &&
        (await preflight([profile('openai-vision', process.env.OPENAI_MODEL || 'gpt-6-luna')]))
          .state === 'available',
      keyActive: store.key?.('state') ?? false,
    })
  } catch (e) {
    return failure(e)
  }
}
export async function POST(req: Request) {
  try {
    const store = await access(req)
    const size = Number(req.headers.get('content-length'))
    // Vercel caps hosted requests. A local request may also carry the video itself.
    if (size > 4_400_000 + (store.kind === 'local' ? clipLimit : 0))
      throw new Problem(413, 'Choose a screenshot up to 4 MB.')
    if (new URL(req.url).searchParams.has('history')) {
      if (store.guest || !store.history)
        throw new Problem(403, 'Creative history is unavailable for this account.')
      if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
        const data = await req.formData()
        const file = data.get('image')
        if (!(file instanceof File)) throw new Problem(422, 'Choose an image.')
        const piece = finishedFields.parse(JSON.parse(String(data.get('piece'))))
        return json(await saveFinished(store.history, piece, Buffer.from(await file.arrayBuffer())))
      }
      const action = await req.json()
      if (action?.action === 'stop_autonomous') {
        const id = z.uuid().parse(action.id)
        const session = await store.history.get(id)
        if (!store.loops || !session?.brief.autonomous)
          throw new Problem(404, 'Background session unavailable.')
        const { status } = await import('@/mcp/creative-loop')
        try {
          await status(store.loops, id)
        } catch {
          throw new Problem(409, 'Session changed. Refresh to check its progress.')
        }
        return json({ ok: true })
      }
      const result = await historyRequest(store.history, action)
      return result instanceof Response ? result : json(result)
    }
    if (new URL(req.url).searchParams.has('images'))
      return json(await searchImages(await req.json()))
    const { projects, references } = await store.list()
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      if (store.guest && references.length >= 20)
        throw new Problem(403, 'Guest libraries hold up to 20 references.')
      const data = await req.formData()
      const file = data.get('image')
      if (!(file instanceof File) || !file.size || file.size > 4_194_304)
        throw new Problem(422, 'Choose a PNG or JPEG up to 4 MB.')
      const upload = String(data.get('upload') || '')
      const lock = upload ? await ticket(store, upload) : null
      const form = fields
        .pick({
          title: true,
          project: true,
          note: true,
          purpose: true,
          source: true,
          tags: true,
          logo: true,
          logoVariant: true,
          required: true,
        })
        .parse({
          title: data.get('title'),
          project: lock?.project ?? data.get('project'),
          note: data.get('note') || '',
          purpose: data.has('purpose') ? JSON.parse(String(data.get('purpose'))) : undefined,
          source: data.get('source') || '',
          tags: JSON.parse(String(data.get('tags') || '[]')),
          logo: (!lock && !data.has('clip') && data.get('logo') === 'true') || undefined,
          logoVariant: data.get('logoVariant') || undefined,
          required: data.get('required') === 'true' || undefined,
        })
      if (!form.logo) delete form.logoVariant
      if (form.logo || form.purpose?.inspirationOnly || lock) delete form.required
      const project = requireProject(projects, form.project)
      const name = uploadName(String(data.get('file') || ''))
      if (data.get('repeated') !== 'true' && alreadySaved(references, project, name))
        throw new Problem(409, `${name} is already in ${project}.`)
      const clip = z
        .enum(clips)
        .optional()
        .parse(data.get('clip') ?? undefined)
      // A hosted clip is already in storage under the ID its browser chose.
      const id = clip && store.kind === 'hosted' ? z.uuid().parse(data.get('id')) : randomUUID()
      const video =
        clip && store.kind === 'local' ? await readClip(data.get('video'), clip) : undefined
      const originalBytes = Buffer.from(await file.arrayBuffer())
      const {
        info,
        data: bytes,
        original,
      } = await describe(originalBytes, !store.guest && data.get('vision') === 'true')
      const ref: Reference = {
        ...form,
        project,
        ...info,
        tags: [...new Set([...form.tags, ...info.tags])].slice(0, 12),
        id,
        ...(name && { file: name }),
        ...(clip && { clip }),
        ...(store.original && !clip && { original }),
        starred: false,
        created: new Date().toISOString(),
      }
      if (lock) await ticket(store, upload, true)
      await store.create(ref, bytes, video, ref.original ? originalBytes : undefined)
      return json(ref)
    }
    const body = await req.json()
    if (body.action === 'discover')
      return json(await searchArt(z.string().trim().min(1).max(100).parse(body.query)))
    if (body.action === 'gut-add') {
      if (gutPreview) throw new Problem(409, 'Gut Check is browser-only in this preview.')
      const changes = gutChangesSchema.parse(body.changes)
      // Changes add up in any order, so retry on top of an edit made elsewhere.
      for (let attempt = 0; ; attempt++) {
        const settings = currentSettings(await store.settings(), { projects, references })
        settings.gutCheck = addGutChanges(settings.gutCheck, changes)
        settings.gutEvidence = addExamples(settings.gutEvidence, changes.examples)
        settings.revision++
        try {
          await store.saveSettings(settings)
          return json(settings)
        } catch (error) {
          if (attempt === 2 || !(error instanceof Problem) || error.status !== 409) throw error
        }
      }
    }
    if (body.action === 'gut-check' || body.action === 'directions') {
      const library = { projects, references }
      const current = currentSettings(await store.settings(), library)
      const settings =
        body.action === 'directions' ? validateSettings(body.settings, library) : current
      if (body.action === 'gut-check') {
        if (gutPreview) throw new Problem(409, 'Gut Check is browser-only in this preview.')
        if (body.revision !== current.revision) throw conflict()
        if (body.result === null) {
          delete settings.gutCheck
          delete settings.gutEvidence
        } else settings.gutCheck = gutCheckSchema.parse(body.result)
      } else {
        // An older Directions editor may omit Gut Check. Never let it clear a round.
        settings.gutCheck = current.gutCheck
        settings.gutEvidence = current.gutEvidence
      }
      settings.revision++
      await store.saveSettings(settings)
      return json(settings)
    }
    if (body.action === 'upload-info')
      return json(await ticket(store, z.string().length(43).parse(body.token)))
    if (body.action === 'save-brief') {
      const brief = briefInput.parse(body.brief)
      return json(
        summarize(
          await store.saveBrief({ ...brief, project: requireProject(projects, brief.project) }),
        ),
      )
    }
    if (body.action === 'rename-brief') {
      const title = briefTitle.parse(body.title)
      await store.renameBrief(z.uuid().parse(body.id), title)
      return json({ title })
    }
    if (body.action === 'delete-brief') {
      await store.removeBrief(z.uuid().parse(body.id))
      return json({ ok: true })
    }
    if (body.action === 'rename-project' || body.action === 'delete-project') {
      const project = requireProject(projects, projectName.parse(body.project))
      const rename = body.action === 'rename-project' ? projectName.parse(body.name) : null
      if (rename && projects.some((p) => p !== project && same(p, rename)))
        throw new Problem(409, 'That project already exists.')
      const mode = rename ? null : z.enum(['keep', 'move', 'purge', 'empty']).parse(body.mode)
      const moveTo =
        mode === 'keep'
          ? unfiledProject(projects, project)
          : mode === 'move'
            ? requireProject(projects, projectName.parse(body.moveTo))
            : null
      if (moveTo === project) throw new Problem(409, 'Choose another project.')
      if (mode === 'purge' || mode === 'empty') {
        // Never delete a brief the designer has not been told about.
        const known = new Set(z.array(z.string()).parse(body.confirmedBriefs ?? []))
        const held = (await store.briefs())?.filter((b) => b.project === project) ?? []
        if (held.some((b) => !known.has(b.id)))
          throw new Problem(409, 'Briefs changed. Reload to review them before deleting.')
      }
      // A project can hold briefs and no references, which leaves nothing to confirm here.
      const ids = mode === 'purge' ? z.array(z.string().min(1)).parse(body.confirmedIds) : []
      const confirmedIds = ids.length ? ids : undefined
      await store.changeProject(project, rename, moveTo, { keep: mode === 'keep', confirmedIds })
      const cleanupPending =
        confirmedIds && store.cleanImages ? await store.cleanImages().catch(() => true) : false
      const library = await store.list()
      return json({
        ...library,
        briefs: await store.briefs(),
        cleanupPending,
        settings: currentSettings(await store.settings(), library),
      })
    }
    if (body.action === 'project') {
      const name = projectName.parse(body.name)
      if (projects.some((p) => same(name, p)))
        throw new Problem(409, 'That project already exists.')
      await store.addProject(name)
      return json({ name })
    }
    if (body.action === 'clear-examples' && store.clearExamples) {
      store.clearExamples()
      const library = await store.list()
      return json({ ...library, settings: currentSettings(await store.settings(), library) })
    }
    if (body.action === 'key' && store.key)
      return json({ key: store.key(z.enum(['create', 'revoke']).parse(body.mode)) })
    const ref = find(references, body.id)
    if (body.action === 'delete') {
      await store.remove(ref)
      return json({ ok: true })
    }
    if (body.action === 'describe') {
      if (store.guest) throw new Problem(403, 'Sign in to describe images.')
      // Describing again replaces only the text the designer was looking at.
      const open = (r: Reference) => measuredOnly(r) || r.description === body.replace
      const taken = new Problem(409, 'This description changed. Reload to see the latest one.')
      if (!open(ref)) throw taken
      const seen = await describeSaved(await store.image(ref))
      // The description takes a while. Keep any edit made elsewhere in the meantime.
      const latest = find((await store.list()).references, ref.id)
      if (!open(latest)) throw taken
      const next: Reference = {
        ...latest,
        description: seen.description,
        tags: [...new Set([...latest.tags, ...seen.tags])].slice(0, 12),
        method: 'visual',
      }
      await store.update(next)
      return json(next)
    }
    if (body.action === 'edit') {
      const input = fields.partial().parse(body.changes)
      const next = {
        ...ref,
        ...input,
        project: requireProject(projects, input.project ?? ref.project),
      }
      if (!next.logo || (Object.hasOwn(body.changes, 'logo') && !input.logoVariant))
        delete next.logoVariant
      if (next.logo || next.purpose?.inspirationOnly) delete next.required
      await store.update(next)
      return json(next)
    }
    throw new Problem(400, 'Unknown operation.')
  } catch (e) {
    return failure(e)
  }
}
