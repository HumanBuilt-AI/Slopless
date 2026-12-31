import { OpenInAgent } from './ai-tools'
import { BriefDelivery } from './brief-delivery'
import './infinite-menu.css'
import { GooeyNav } from './GooeyNav'
import SpecularButton from './SpecularButton'
import { track } from './analytics'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Upload, Trash2, ArrowUpRight, ArrowRight, Check, ChevronDown, Plus } from 'lucide-react'
import {
  type Invite,
  type Reference,
  alreadySaved,
  clipLimit,
  cleanTags,
  measuredOnly,
  fileTitle,
  uploadName,
  aspects,
  isLogo,
  logoVariants,
  purposeLines,
  unfiledProject,
} from '@/lib/model'
import { findDirection, optionsFor, resolveDirection } from '@/lib/directions'
import { about } from './panel-about'
import { gutSummary } from '@/lib/gut-check'
import { nameField } from '@/lib/product'
import { makeBrief } from '@/lib/brief'
import { titleFor, type BriefSummary, type SavedBrief } from '@/lib/briefs'
import { automaticScope, referenceScope, selectionLimit, previewLimit } from '@/lib/selection'
import { api, mcpLibrary, message, referenceImage, saveReference, type State } from './client'
import { clipKind } from './clip'
import { LearnedLines } from './evidence'
import { createInfiniteMenu, type InfiniteMenu } from './infinite-menu'
import {
  ActionButton,
  Artwork,
  ClipPlayer,
  Modal,
  ProjectSelect,
  useAction,
  BriefCopyButton,
  CopyButton,
} from './shared'

export type Draft = Invite & {
  token?: string
  files?: File[]
  title?: string
  showSource?: boolean
}
const fileHelp =
  'PNG, JPEG or WebP up to 4 MB, static SVG up to 1 MB, or GIF or MP4 up to 25 MB and 2 minutes'

// Once chosen, image analysis stays on for later uploads from this browser until it is turned off.
const visionKey = 'slopless-vision'
function visionChoice() {
  try {
    return localStorage.getItem(visionKey) === 'yes'
  } catch {
    return false
  }
}
function rememberVision(on: boolean) {
  try {
    if (on) localStorage.setItem(visionKey, 'yes')
    else localStorage.removeItem(visionKey)
  } catch {
    // Storage can be blocked. The choice still applies to this upload.
  }
}

function selection(files: File[]) {
  const valid = files.filter(
    (file) =>
      file.size > 0 &&
      (clipKind(file)
        ? file.size <= clipLimit
        : file.type === 'image/svg+xml'
          ? file.size <= 1_048_576
          : ['image/png', 'image/jpeg', 'image/webp'].includes(file.type) &&
            file.size <= 4_194_304),
  )
  const skipped = files.length - valid.length
  return {
    files: valid,
    warning: skipped ? `Skipped ${skipped}. Choose ${fileHelp}.` : '',
  }
}

// Leave out files the project already has, and repeats within one selection.
function split(files: File[], references: Reference[], project: string) {
  const names = new Set<string>()
  const fresh: File[] = []
  const repeats: File[] = []
  for (const file of files) {
    const name = uploadName(file.name).toLowerCase()
    const repeat = names.has(name) || alreadySaved(references, project, file.name)
    if (name) names.add(name)
    ;(repeat ? repeats : fresh).push(file)
  }
  return { fresh, repeats }
}
function repeatNotice(repeats: File[], project: string) {
  if (!repeats.length) return ''
  if (repeats.length === 1) return `Skipped ${repeats[0].name}. It’s already in ${project}.`
  const more = repeats.length - 3
  const names = repeats.slice(0, 3).map((file) => file.name)
  return `Skipped ${repeats.length} files already in ${project}: ${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`
}

export function Editor({
  onProjectCreated,
  item,
  library,
  draft,
  done,
  described,
  close,
}: {
  onProjectCreated: (name: string) => void
  described?: (ref: Reference) => void
  item?: Reference
  library: State
  draft: Draft
  done: (refs: Reference[], result?: 'deleted' | 'partial') => void
  close: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [focus, setFocus] = useState(item?.purpose?.focus ?? [])
  const [logo, markLogo] = useState(!!item?.logo)
  const [concept, setConcept] = useState(!!item?.purpose?.inspirationOnly)
  const [project, choose] = useState(item?.project || draft.project)
  const [{ files: chosen, warning }, setSelection] = useState(() => selection(draft.files ?? []))
  // Checked again whenever the project changes.
  const [anyway, addAnyway] = useState('')
  const repeated = anyway === project
  const { fresh: files, repeats } = repeated
    ? { fresh: chosen, repeats: [] }
    : split(chosen, library.references, project)
  const notice = [repeatNotice(repeats, project), warning].filter(Boolean).join(' ')
  const file = files[0]
  const batch = files.length > 1
  const otherLogos = library.references.filter((r) => r.id !== item?.id && isLogo(r, project))
  const kind = file && clipKind(file)
  const [preview, url] = useState<{ file: File; src: string }>()
  // Follow the file until the designer types a title.
  const [typed, name] = useState<string | undefined>(item?.title)
  const suggested = file && ((file === draft.files?.[0] && draft.title) || fileTitle(file.name))
  const title = typed ?? suggested ?? ''
  const [remove, confirm] = useState(false),
    [zoom, expand] = useState(false)
  const [progress, setProgress] = useState(0)
  const { error, pending, run, clearError } = useAction()
  const [vision, setVision] = useState(visionChoice)
  const [describing, setDescribing] = useState(false)
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
    }
  }, [])
  function attach(list?: FileList | null) {
    if (!list?.length || item || pending || creating) return
    clearError()
    if (draft.token && list.length > 1) {
      setSelection({ files: [], warning: 'This link accepts one file.' })
      return
    }
    const next = selection(Array.from(list))
    setSelection(next)
    addAnyway('')
    if (batch || next.files.length > 1 || !title) name(undefined)
  }
  useEffect(() => {
    if (!file || file.type === 'image/svg+xml') return
    const path = URL.createObjectURL(file)
    url({ file, src: path })
    return () => URL.revokeObjectURL(path)
  }, [file])
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      attach(e.clipboardData?.files)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  const saveLabel = item
    ? 'Save changes'
    : batch
      ? `Save ${files.length} references`
      : 'Save reference'
  const pendingLabel = batch ? `Saving ${progress} of ${files.length}…` : 'Saving…'
  const editor = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const purpose = {
          focus,
          borrow: String(data.get('borrow') ?? '').trim(),
          avoid: String(data.get('avoid') ?? '').trim(),
          // A logo is placed exactly as it is, never used as a loose idea.
          inspirationOnly: concept && (batch || !logo),
        }
        const tags = cleanTags(String(data.get('tags')))
        run(async () => {
          if (tags.length > 12 || tags.some((t) => t.length > 40))
            throw Error('Use up to 12 tags, 40 characters each.')
          if (item) {
            const next = await api({
              action: 'edit',
              id: item.id,
              changes: {
                project,
                title,
                tags,
                source: data.get('source'),
                note: data.get('note'),
                purpose,
                logo: logo && !item.clip,
                logoVariant: data.get('logoVariant') || undefined,
                required: data.get('required') === 'on' && !concept && !logo,
                description: data.get('description'),
              },
            })
            done([next])
          } else {
            if (!file) throw Error('Choose a file first.')
            if (purposeLines(purpose).length) data.set('purpose', JSON.stringify(purpose))
            data.set('project', project)
            data.set('tags', JSON.stringify(tags))
            data.set('logo', String(logo && !batch))
            data.set(
              'required',
              String(!logo && !batch && !concept && data.get('required') === 'on'),
            )
            if (draft.token) data.set('upload', draft.token)
            // Keep each request within the per-image limit, even for Select All.
            const saved: Reference[] = []
            const failed: File[] = []
            let failure = ''
            for (const [index, image] of files.entries()) {
              if (closed.current) break
              setProgress(index + 1)
              data.set('title', batch ? fileTitle(image.name) : title)
              try {
                saved.push(await saveReference(data, image, repeated))
                track('reference_saved', draft.token ? 'mcp' : 'web')
              } catch (err) {
                failed.push(image)
                failure ||= message(err)
              }
            }
            if (saved.length) done(saved, failed.length || closed.current ? 'partial' : undefined)
            if (failed.length) {
              setSelection({ files: failed, warning: '' })
              if (batch) name(undefined)
              throw Error(
                batch
                  ? `${saved.length} saved. ${failed.length} failed. ${failed[0].name} — ${failure}`
                  : failure,
              )
            }
          }
        })
      }}
    >
      <div className="editor" inert={pending}>
        <div className="viewer">
          {item?.clip === 'mp4' ? (
            <div className="fullimage film">
              <ClipPlayer item={item} />
            </div>
          ) : item ? (
            <button
              type="button"
              className={'fullimage ' + (zoom ? 'zoom' : '')}
              aria-label="Toggle image size"
              onClick={() => expand(!zoom)}
            >
              {item.clip ? <ClipPlayer item={item} /> : <Artwork item={item} />}
            </button>
          ) : (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                attach(e.dataTransfer.files)
              }}
            >
              <input
                aria-label="Choose screenshot"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,video/mp4"
                multiple={!draft.token}
                onChange={(e) => {
                  attach(e.currentTarget.files)
                  e.currentTarget.value = ''
                }}
              />
              {preview && preview.file === file ? (
                <>
                  {kind === 'mp4' ? (
                    <video
                      aria-label="Selected video"
                      src={preview.src}
                      autoPlay
                      loop
                      muted
                      playsInline
                    />
                  ) : (
                    <img alt="Selected screenshot" src={preview.src} />
                  )}
                  <span>{batch ? 'Change selection' : 'Choose another file'}</span>
                </>
              ) : (
                <>
                  <Upload size={28} />
                  <b>
                    {file?.type === 'image/svg+xml'
                      ? file.name
                      : draft.token
                        ? 'Choose a file'
                        : 'Choose one or more files'}
                  </b>
                  <span>Click, drop or paste {fileHelp}.</span>
                </>
              )}
            </label>
          )}
          {item && (
            <div className="image-info">
              <span>
                {item.width} × {item.height} &nbsp; / &nbsp;{' '}
                {item.method === 'example'
                  ? 'Example'
                  : item.method === 'visual'
                    ? 'OpenAI analysis'
                    : measuredOnly(item)
                      ? 'Colors only, no description yet'
                      : 'Color analysis'}
              </span>
              <div>
                {item.colors.map((c) => (
                  <i key={c} title={c} style={{ background: c }} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="stack details">
          {batch ? (
            <div>
              <b>{files.length} files selected</b>
              <p className="helper">
                Each filename becomes a title. The details below apply to all selected files.
              </p>
            </div>
          ) : (
            <label>
              Title
              <input
                name="title"
                value={title}
                maxLength={100}
                placeholder="Name this reference"
                required
                onChange={(e) => name(e.target.value)}
              />
            </label>
          )}
          <ProjectSelect
            projects={library.projects}
            name={project}
            onChange={choose}
            onCreate={() => setCreating(true)}
            locked={!!draft.token}
          />
          {!item && library.retainsOriginals === false && (
            <p className="helper">
              This library saves a JPEG preview. Keep the original to attach separately.
            </p>
          )}
          {!batch && !kind && !item?.clip && !draft.token && (
            <div className="logo-mark">
              <label className="opt">
                <button
                  type="button"
                  role="switch"
                  aria-checked={logo}
                  aria-describedby="logo-help"
                  onClick={() => markLogo(!logo)}
                />
                This is our logo
              </label>
              <p className="helper" id="logo-help">
                {logo && otherLogos.length
                  ? `${otherLogos.length === 1 ? otherLogos[0].title + ' is' : otherLogos.length + ' others are'} also marked in ${project}. Set a primary version or pick a specific logo in your brief.`
                  : `Slopless adds it to ${project} briefs and tells your agent to use this exact file. If you pick the images yourself, pick it too.`}
              </p>
              {logo ? (
                <label>
                  Logo version
                  <select name="logoVariant" defaultValue={item?.logoVariant || ''}>
                    <option value="">Unspecified</option>
                    {logoVariants.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <small>
                    Use a standalone file. Add placement instructions in the designer note.
                  </small>
                </label>
              ) : (
                !concept && (
                  <label className="opt">
                    <input type="checkbox" name="required" defaultChecked={item?.required} />
                    Use the actual file when selected
                  </label>
                )
              )}
            </div>
          )}
          <label>
            Designer note
            <textarea
              name="note"
              defaultValue={item?.note ?? draft.note}
              rows={3}
              maxLength={1200}
              placeholder="Why did you save this image?"
            />
          </label>
          <details className="extra-fields" open={purposeLines(item?.purpose).length > 0}>
            <summary>Reference purpose</summary>
            <div className="stack">
              <div>
                <p className="helper">What should this image guide?</p>
                <div className="aspects" role="group" aria-label="Reference focus">
                  {aspects.map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={focus.includes(a)}
                      onClick={() =>
                        setFocus(focus.includes(a) ? focus.filter((f) => f !== a) : [...focus, a])
                      }
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                Borrow
                <textarea
                  name="borrow"
                  rows={2}
                  maxLength={500}
                  defaultValue={item?.purpose?.borrow}
                  placeholder="The tight type and alignment in the top left"
                />
              </label>
              <label>
                Avoid
                <textarea
                  name="avoid"
                  rows={2}
                  maxLength={500}
                  defaultValue={item?.purpose?.avoid}
                  placeholder="The red background and oversized logo"
                />
              </label>
              <label className="opt">
                <input
                  type="checkbox"
                  disabled={logo && !batch}
                  checked={concept && (batch || !logo)}
                  onChange={(e) => setConcept(e.target.checked)}
                />
                Inspiration only
              </label>
              <p className="helper">
                Use the idea without recreating the image. These choices follow the reference
                wherever you use it.
              </p>
            </div>
          </details>
          <details
            className="extra-fields"
            onInvalid={(event) => {
              event.currentTarget.open = true
            }}
            open={Boolean(item?.source || item?.tags.length || draft.source || draft.showSource)}
          >
            <summary>Tags and source link</summary>
            <div className="stack">
              <label>
                Tags
                <input
                  name="tags"
                  defaultValue={item?.tags?.join(', ')}
                  placeholder="Portfolio, editorial, type"
                />
              </label>
              <label>
                Source URL{' '}
                <input
                  name="source"
                  type="url"
                  pattern="https?://.+"
                  defaultValue={item?.source ?? draft.source}
                  placeholder="https://…"
                  maxLength={1000}
                />
              </label>
            </div>
          </details>
          {item ? (
            <>
              <label>
                Design observations
                <textarea
                  key={item.description}
                  name="description"
                  rows={measuredOnly(item) ? 4 : 8}
                  maxLength={1600}
                  defaultValue={item.description}
                />
              </label>
              {(measuredOnly(item) || (library.vision && item.method === 'visual')) && (
                <div className="stack">
                  <p className="helper">
                    {measuredOnly(item)
                      ? 'Slopless has only measured this image’s colors, so briefs say it has no description. ' +
                        (library.vision
                          ? 'Describe it to add light, materials, type, mood and what to borrow. This sends the image to OpenAI.'
                          : 'Write what matters about it here.')
                      : 'Describing it again replaces the saved observations and sends the image to OpenAI.'}
                  </p>
                  {library.vision && (
                    <button
                      type="button"
                      className="btn"
                      disabled={pending}
                      onClick={() =>
                        run(async () => {
                          setDescribing(true)
                          try {
                            described?.(
                              await api({
                                action: 'describe',
                                id: item.id,
                                ...(!measuredOnly(item) && { replace: item.description }),
                              }),
                            )
                          } finally {
                            setDescribing(false)
                          }
                        })
                      }
                    >
                      {describing
                        ? 'Describing…'
                        : measuredOnly(item)
                          ? 'Describe this image'
                          : 'Describe again'}
                    </button>
                  )}
                </div>
              )}
              {item.source && (
                <a href={item.source} target="_blank" rel="noreferrer">
                  Visit source <ArrowUpRight size={14} />
                </a>
              )}
            </>
          ) : (
            <>
              {library.vision && (
                <label className="opt">
                  <input
                    type="checkbox"
                    name="vision"
                    value="true"
                    checked={vision}
                    onChange={(e) => {
                      setVision(e.target.checked)
                      rememberVision(e.target.checked)
                    }}
                  />
                  Describe {batch ? 'all selected images' : 'this image'} with OpenAI, covering
                  light, materials, type, mood and what to borrow
                </label>
              )}
              {files.some(clipKind) && (
                <p className="helper">
                  Videos and GIFs play in your library. Your agent sees one still frame.
                </p>
              )}
              <p className="helper">
                Slopless measures colors and proportions.{' '}
                {library.vision
                  ? vision
                    ? 'This choice stays on for your next uploads.'
                    : 'Without a description, briefs tell your agent that only colors were measured.'
                  : 'No image is sent to an AI service during upload.'}
              </p>
            </>
          )}
          {(error || notice) && <p role="alert">{error || notice}</p>}
          {repeats.length > 0 && (
            <p className="helper">
              Different picture, same name?{' '}
              <button type="button" className="text-link" onClick={() => addAnyway(project)}>
                Add anyway
              </button>
            </p>
          )}
        </div>
      </div>
      <footer>
        {item && !remove && (
          <button
            type="button"
            className="icon danger mr-auto"
            aria-label="Delete reference"
            onClick={() => confirm(true)}
            disabled={pending}
          >
            <Trash2 />
          </button>
        )}
        {remove && item ? (
          <>
            <span className="mr-auto">Permanently delete this reference?</span>
            <button type="button" className="btn" onClick={() => confirm(false)}>
              Keep
            </button>
            <button
              type="button"
              className="btn primary danger-bg"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await api({ action: 'delete', id: item.id })
                  done([item], 'deleted')
                })
              }
            >
              Delete
            </button>
          </>
        ) : (
          <>
            <button className="btn" type="button" onClick={close}>
              Cancel
            </button>
            <ActionButton type="submit" disabled={pending || (!item && !file)}>
              {pending && !describing ? pendingLabel : saveLabel}
            </ActionButton>
          </>
        )}
      </footer>
    </form>
  )
  return (
    <>
      {editor}
      {creating && (
        <Modal
          title="New project"
          about={about.project}
          icon="folder"
          close={() => setCreating(false)}
        >
          <NewProject
            done={(name) => {
              onProjectCreated(name)
              choose(name)
              setCreating(false)
            }}
          />
        </Modal>
      )}
    </>
  )
}

export function EditProject({
  project,
  library,
  close,
  done,
}: {
  project: string
  library: State
  close: () => void
  done: (
    next: Pick<State, 'projects' | 'references' | 'settings'> & { cleanupPending?: boolean },
    name: string | null,
  ) => void
}) {
  const [name, setName] = useState(project)
  const [deleting, setDeleting] = useState(false)
  const [moveTo, move] = useState('')
  const { run, error, pending, clearError } = useAction()
  const [mode, setMode] = useState<'keep' | 'move' | 'purge'>('keep')
  const [confirming, confirm] = useState(false)
  const ids = library.references.filter((r) => r.project === project).map((r) => r.id)
  const count = ids.length
  const briefs = library.briefs?.filter((b) => b.project === project).map((b) => b.id) ?? []
  const filled = count + briefs.length > 0
  const contents = briefs.length ? 'images, notes and briefs' : 'images and notes'
  const others = library.projects.filter((p) => p !== project)
  const unfiled = unfiledProject(library.projects, project)
  const purge = deleting && filled && mode === 'purge'
  const label = [
    (count > 0 || !briefs.length) && (count === 1 ? '1 reference' : count + ' references'),
    briefs.length > 0 && (briefs.length === 1 ? '1 brief' : briefs.length + ' briefs'),
  ]
    .filter(Boolean)
    .join(' and ')
  return (
    <form
      className="pad stack project-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (purge && !confirming) {
          confirm(true)
          return
        }
        run(async () => {
          const next = await api(
            deleting
              ? {
                  action: 'delete-project',
                  project,
                  mode: filled ? mode : 'empty',
                  moveTo: mode === 'move' ? moveTo : undefined,
                  confirmedIds: purge ? ids : undefined,
                  confirmedBriefs: purge ? briefs : undefined,
                }
              : { action: 'rename-project', project, name: name.trim() },
          )
          done(next, deleting ? null : name.trim())
        })
      }}
    >
      {deleting ? (
        <>
          <h3>
            {confirming ? 'Permanently delete' : 'Delete'} “{project}”?
          </h3>
          {confirming ? (
            <p role="alert">
              The project and all its images{briefs.length ? ', notes and briefs' : ' and notes'}{' '}
              will be permanently deleted ({label}). This can’t be undone.
            </p>
          ) : filled ? (
            <fieldset className="delete-options" disabled={pending}>
              <legend>
                {count + briefs.length === 1 && count
                  ? 'What should happen to this reference?'
                  : 'What should happen to these ' + label + '?'}
              </legend>
              {(['keep', 'move', 'purge'] as const).map((value) => {
                const title = {
                  keep: briefs.length ? 'Keep references and briefs' : 'Keep references',
                  move: briefs.length ? 'Move references and briefs' : 'Move references',
                  purge: 'Delete everything',
                }[value]
                const detail = {
                  keep: `Save ${contents} in ${unfiled}.`,
                  move: others.length
                    ? 'Choose another project.'
                    : 'Create a second project to move them.',
                  purge: `Permanently remove ${contents}.`,
                }[value]
                return (
                  <div key={value}>
                    <label>
                      <input
                        type="radio"
                        name="disposition"
                        aria-label={title}
                        checked={mode === value}
                        disabled={value === 'move' && !others.length}
                        onChange={() => {
                          clearError()
                          setMode(value)
                        }}
                      />
                      <span>
                        {title}
                        <small>{detail}</small>
                      </span>
                    </label>
                    {value === 'move' && mode === 'move' && (
                      <select
                        aria-label={'Move ' + label + ' to'}
                        required
                        value={moveTo}
                        onChange={(e) => move(e.target.value)}
                      >
                        <option disabled value="">
                          Choose a project
                        </option>
                        {others.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
            </fieldset>
          ) : (
            <p>This project is empty. Deleting it can’t be undone.</p>
          )}
          <p className="helper">Pending upload links will expire.</p>
        </>
      ) : (
        <>
          <label>
            Project name
            <input
              required
              autoFocus
              onFocus={(e) => e.target.select()}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p className="helper">{label} · Renaming keeps your references and design direction.</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="project-buttons">
        {deleting ? (
          <>
            <button
              type="button"
              className="btn"
              key="back"
              disabled={pending}
              onClick={() => {
                clearError()
                if (confirming) confirm(false)
                else {
                  setDeleting(false)
                  setMode('keep')
                  move('')
                }
              }}
            >
              Back
            </button>
            <button
              key={confirming ? 'confirm' : 'review'}
              className={confirming || !filled ? 'btn primary danger-bg' : 'btn primary'}
              type="submit"
              disabled={pending || (filled && mode === 'move' && !moveTo)}
            >
              {confirming
                ? 'Permanently delete'
                : purge
                  ? 'Review deletion'
                  : !filled
                    ? 'Delete project'
                    : mode === 'move'
                      ? 'Move and delete project'
                      : briefs.length
                        ? 'Delete project, keep its contents'
                        : 'Delete project, keep references'}
            </button>
          </>
        ) : (
          <>
            <button
              className="danger"
              type="button"
              disabled={pending}
              onClick={() => {
                clearError()
                setDeleting(true)
              }}
            >
              <Trash2 />
              Delete project
            </button>
            <button className="btn" type="button" onClick={close}>
              Cancel
            </button>
            <ActionButton
              type="submit"
              disabled={pending || !name.trim() || name.trim() === project}
            >
              Save changes
            </ActionButton>
          </>
        )}
      </div>
    </form>
  )
}

export function NewProject({ done }: { done: (name: string) => void }) {
  const { run, error, pending } = useAction()
  return (
    <form
      className="pad stack"
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name')).trim()
        run(async () => {
          const data = await api({ action: 'project', name })
          done(data.name)
        })
      }}
    >
      <label>
        Project name
        <input
          name="name"
          maxLength={60}
          required
          placeholder="e.g. Portfolio redesign"
          autoFocus
        />
      </label>
      <p className="helper">
        Briefs combine matching project references with your chosen direction.
      </p>
      {error && <p role="alert">{error}</p>}
      <ActionButton disabled={pending}>
        <Plus />
        Create project
      </ActionButton>
    </form>
  )
}

function BriefGallery({
  items,
  selected,
  toggle,
}: {
  items: Reference[]
  selected: string[]
  toggle: (id: string) => void
}) {
  const [active, focus] = useState(0)
  const [moving, move] = useState(true)
  const [playing, play] = useState(false)
  const [supported, support] = useState(true)
  const [attempt, retry] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<InfiniteMenu>(null)
  const single = items.length === 1
  const item = items[active]
  const position = selected.indexOf(item.id)
  const full = selected.length >= selectionLimit

  function pick(index: number) {
    play(false)
    const { id } = items[index]
    if (!full || selected.includes(id)) toggle(id)
  }
  // The gallery outlives each render, so it reads the current props through this.
  const latest = useRef({ items, pick })
  useEffect(() => {
    latest.current = { items, pick }
  })

  useEffect(() => {
    menu.current = createInfiniteMenu(root.current!, {
      count: latest.current.items.length,
      load: (index) => referenceImage(latest.current.items[index]),
      onActive: focus,
      onMoving: move,
      onPick: (index) => latest.current.pick(index),
      onInteract: () => play(false),
      onRestore: () => retry((n) => n + 1),
    })
    support(!!menu.current)
    return () => menu.current?.destroy()
  }, [attempt])
  useEffect(() => {
    if (!single && !matchMedia('(prefers-reduced-motion: reduce)').matches) play(true)
  }, [single])
  useEffect(() => menu.current?.play(playing), [playing, attempt])
  useEffect(() => {
    menu.current?.select(selected.map((id) => items.findIndex((item) => item.id === id)))
  }, [items, selected, attempt])

  if (!supported)
    return (
      <section className="brief-gallery" aria-label="Brief references">
        <p className="helper pad">
          This browser can’t show the image gallery. Use the References list instead.
        </p>
      </section>
    )
  return (
    <section className="brief-gallery" aria-label="Brief references">
      <div
        ref={root}
        className="infinite-menu"
        role="group"
        aria-roledescription="carousel"
        aria-label="Browse references with the arrow keys. Press Enter to select."
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            play(false)
            menu.current?.step(['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1)
          } else if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) {
            e.preventDefault()
            if (!e.repeat) menu.current?.activate()
          }
        }}
      >
        <div className="infinite-menu-info" data-moving={moving}>
          <div aria-live={playing ? 'off' : 'polite'}>
            <h3>{item.title}</h3>
            {item.note && <p>{item.note}</p>}
          </div>
          <button
            type="button"
            aria-label={'Include ' + item.title}
            aria-pressed={position >= 0}
            aria-disabled={position < 0 && full}
            onClick={() => menu.current?.activate()}
          >
            {position < 0 ? <Plus size={22} /> : position + 1}
          </button>
        </div>
      </div>
      <div className="gallery-caption">
        <span>
          {selected.length
            ? selected.length + ' picked' + (full ? ' · Limit reached' : '')
            : single
              ? 'Tap to pick'
              : 'Drag to explore · Tap the center to pick'}
        </span>
        {!single && (
          <button
            type="button"
            className="text-link"
            aria-label={playing ? 'Pause rotation' : 'Play rotation'}
            onClick={() => play(!playing)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>
    </section>
  )
}

type PickMode = 'auto' | 'pick'

function ReferencePicker({
  items,
  shared,
  direction,
  mode,
  selected,
  excluded,
  setMode,
  select,
  exclude,
}: {
  items: Reference[]
  shared: Reference[]
  direction: string
  mode: PickMode
  selected: string[]
  excluded: string[]
  setMode: (mode: PickMode) => void
  select: (ids: string[]) => void
  exclude: (ids: string[]) => void
}) {
  const [filter, search] = useState('')
  const [open, expand] = useState(mode === 'pick')
  const [offset, move] = useState(0)
  const auto = mode === 'auto'
  const chosen = auto ? excluded : selected
  const full = chosen.length >= selectionLimit
  const matching = (r: Reference) =>
    [r.title, r.note, ...purposeLines(r.purpose), ...r.tags]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase().trim())
  const filtered = items.filter(matching)
  const extras = auto ? [] : shared.filter(matching)
  const count = items.length + (auto ? 0 : shared.length)
  function change(next: PickMode) {
    if (next === mode) return
    setMode(next)
    search('')
    move(0)
    if (next === 'pick') expand(true)
  }
  function toggle(id: string) {
    const next = chosen.includes(id) ? chosen.filter((v) => v !== id) : [...chosen, id]
    if (auto) exclude(next)
    else select(next)
  }
  function row(item: Reference) {
    const position = chosen.indexOf(item.id)
    const listed = position !== -1
    const used = auto ? !listed : listed
    return (
      <button
        key={item.id}
        type="button"
        className="pick-row"
        aria-label={(auto ? 'Use ' : 'Select ') + item.title}
        aria-pressed={used}
        data-picked={!auto && listed}
        data-left-out={auto && listed}
        disabled={!listed && full}
        onClick={() => toggle(item.id)}
      >
        <span className="sample">
          <Artwork item={item} />
        </span>
        <span>
          <strong>{item.title}</strong>
          <small>{auto && listed ? 'Left out' : (item.logo ? 'Logo · ' : '') + item.project}</small>
        </span>
        <span className="pick-number">
          {auto ? used && <Check size={14} strokeWidth={3} /> : listed && position + 1}
        </span>
      </button>
    )
  }
  return (
    <section className="reference-picker" aria-label="References">
      <h4>References</h4>
      <GooeyNav className="pick-mode" label="Who picks the references" active={mode}>
        <button type="button" aria-pressed={auto} onClick={() => change('auto')}>
          Slopless picks
        </button>
        <button type="button" aria-pressed={!auto} onClick={() => change('pick')}>
          I’ll pick
        </button>
      </GooeyNav>
      <p className="helper">
        {auto
          ? 'Slopless finds the best matches for your task. Tap any image you want left out.'
          : 'Tap the images you want, in order. Only these go in the brief.'}
      </p>
      <details open={open} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>
          {auto
            ? items.length -
              excluded.length +
              ' to choose from' +
              (excluded.length ? ' · ' + excluded.length + ' left out' : '')
            : selected.length
              ? selected.length + ' picked'
              : 'None picked yet'}
        </summary>
        {count > previewLimit && (
          <input
            type="search"
            aria-label="Filter available references"
            placeholder="Find by name, note or tag"
            value={filter}
            onChange={(e) => {
              search(e.target.value)
              move(0)
            }}
          />
        )}
        {!filtered.length && !extras.length && (
          <p role="status">No references found. Try another search.</p>
        )}
        {open && filtered.slice(offset, offset + previewLimit).map(row)}
        {filtered.length > previewLimit && (
          <PreviewPages total={filtered.length} offset={offset} move={move} />
        )}
        {open && extras.length > 0 && (
          <div
            className="shared-picks"
            role="group"
            aria-label={'From your ' + direction + ' direction'}
          >
            <h4>From your {direction} direction</h4>
            <p className="helper">
              Every project that uses {direction} can borrow these. They’re only in this brief if
              you pick them.
            </p>
            {extras.map(row)}
          </div>
        )}
        {full && (
          <p role="status">
            {auto
              ? 'You can leave out up to ' + selectionLimit + ' images per brief.'
              : 'You can pick up to ' + selectionLimit + ' images per brief.'}
          </p>
        )}
        {chosen.length > 0 && (
          <button
            type="button"
            className="text-link"
            onClick={() => (auto ? exclude([]) : select([]))}
          >
            {auto ? 'Put them all back' : 'Clear my picks'}
          </button>
        )}
      </details>
    </section>
  )
}

function PreviewPages({
  offset,
  total,
  move,
}: {
  offset: number
  total: number
  move: (offset: number) => void
}) {
  return (
    <div className="line preview-pages">
      <button
        className="btn"
        type="button"
        disabled={offset === 0}
        onClick={() => move(offset - previewLimit)}
      >
        Previous
      </button>
      <span aria-live="polite">
        {offset + 1}–{Math.min(offset + previewLimit, total)} of {total}
      </span>
      <button
        className="btn"
        type="button"
        disabled={offset + previewLimit >= total}
        onClick={() => move(offset + previewLimit)}
      >
        Next
      </button>
    </div>
  )
}

// Shows exactly what “Copy for any AI chat” copies, with the task and section titles picked out.
const briefSection =
  /^(Best format — .*|Attachments to verify|Brand guidelines · .*|Direction — .*|Print setup|References|Project previews · .*|Using the images|Design checks|No direct matches.*|No matching references\..*)$/
export function BriefText({ text, task }: { text: string; task: string }) {
  const [open, expand] = useState(false)
  const start = text.indexOf('\n') + 1
  return (
    <div className="brief-text">
      <pre id="brief-text" data-open={open}>
        {text.slice(0, start)}
        <strong className="brief-task">{task}</strong>
        {text
          .slice(start + task.length)
          .split('\n')
          .map((line, i) => (
            <Fragment key={i}>
              {i > 0 && '\n'}
              {briefSection.test(line) ? <strong>{line}</strong> : line}
            </Fragment>
          ))}
      </pre>
      <button
        type="button"
        className="text-link"
        aria-expanded={open}
        aria-controls="brief-text"
        onClick={() => expand(!open)}
      >
        {open ? 'Show less' : 'Read full brief'}
      </button>
    </div>
  )
}

// A launch brief without a name leaves the agent guessing, so ask before it is copied.
function ProductName({ room, add }: { room: number; add: (name: string) => void }) {
  const [name, set] = useState('')
  const most = Math.min(80, room - nameField.length - 1)
  if (most < 1) return null
  return (
    <form
      className="product-name"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) add(name.trim())
      }}
    >
      <label htmlFor="product-name">Which product is this for?</label>
      <div>
        <input
          id="product-name"
          aria-describedby="product-name-note"
          autoComplete="off"
          maxLength={most}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button className="btn" disabled={!name.trim()}>
          Add to brief
        </button>
      </div>
      <p className="helper" id="product-name-note">
        This brief doesn’t name it. If you leave it out, your agent will look for a name on the
        product or its packaging and check it with you.
      </p>
    </form>
  )
}

export type BriefChoices = {
  start: string
  initial: string
  project: string
  override: string
  selected: string[]
  excluded: string[]
  mode: PickMode
}

// Choices survive closing the window, but not another starting point or a missing project.
// References that left the project or direction since then are dropped.
function restoreChoices(library: State, start: string, initial: string, saved?: BriefChoices) {
  if (!saved || saved.start !== start || saved.initial !== initial) return
  if (saved.project && !library.projects.includes(saved.project)) return
  if (saved.override && !library.settings.directions.some((d) => d.name === saved.override)) return
  const { direction } = resolveDirection(library.settings, saved.project, saved.override)
  const ids = new Set(
    referenceScope(library.references, saved.project, direction).map((item) => item.id),
  )
  return {
    ...saved,
    selected: saved.selected.filter((id) => ids.has(id)),
    excluded: saved.excluded.filter((id) => ids.has(id)),
  }
}

// A saved brief fills in the form again. Anything deleted since then is left out.
function reopen(
  library: State,
  { project, choices }: SavedBrief,
): Omit<BriefChoices, 'start' | 'initial'> {
  const override = findDirection(library.settings, choices.override)?.name ?? ''
  const { direction } = resolveDirection(library.settings, project, override)
  const ids = new Set(referenceScope(library.references, project, direction).map((r) => r.id))
  return {
    project,
    override,
    mode: choices.mode,
    selected: choices.selected.filter((id) => ids.has(id)),
    excluded: choices.excluded.filter((id) => ids.has(id)),
  }
}

export function Brief({
  library,
  start,
  initial,
  reference,
  saved,
  from,
  onChoices,
  onBrief,
  onSaved,
  openProject,
  agents,
}: {
  library: State
  start: string
  initial: string
  reference?: Reference
  saved?: BriefChoices
  from?: SavedBrief
  onChoices: (choices?: BriefChoices) => void
  onBrief: (matches: Reference[]) => void
  onSaved: (brief: BriefSummary) => void
  openProject: (project: string) => void
  // The names of the connected agents, the most recently used first.
  agents: string[]
}) {
  const [restored] = useState(() =>
    from
      ? reopen(library, from)
      : reference
        ? undefined
        : restoreChoices(library, start, initial, saved),
  )
  const [project, choose] = useState(
      restored?.project ?? (library.projects.length === 1 ? library.projects[0] : start),
    ),
    [task, change] = useState(from?.task ?? ''),
    [brief, show] = useState<ReturnType<typeof makeBrief>>()
  const [override, prefer] = useState(restored?.override ?? initial)
  const [analysis, include] = useState(true)
  const [selected, select] = useState<string[]>(
    restored?.selected ?? (reference ? [reference.id] : []),
  )
  const [excluded, exclude] = useState<string[]>(restored?.excluded ?? [])
  const [mode, setMode] = useState<PickMode>(restored?.mode ?? (reference ? 'pick' : 'auto'))
  const [problem, fail] = useState('')
  const result = useRef<HTMLHeadingElement>(null)
  const [studioId, setStudioId] = useState<string>()
  const [keeping, keep] = useState<'saving' | 'saved' | 'failed'>()
  const kept = useRef({ id: '', project: '', text: '', last: Promise.resolve() })
  const previews = useRef<HTMLDivElement>(null)
  // Opening one reference or an earlier brief is a separate task, so it leaves these choices alone.
  useEffect(() => {
    if (reference || from) return
    onChoices(
      selected.length || excluded.length || mode === 'pick'
        ? { start, initial, project, override, selected, excluded, mode }
        : undefined,
    )
  }, [reference, from, onChoices, start, initial, project, override, selected, excluded, mode])
  const showing = !!brief
  useEffect(() => {
    if (!showing) return
    result.current?.closest('dialog')?.scrollTo(0, 0)
    result.current?.focus({ preventScroll: true })
  }, [showing])
  const { direction, origin } = resolveDirection(library.settings, project)
  const applied = resolveDirection(library.settings, project, override).direction
  const scope = referenceScope(library.references, project, applied)
  const items = automaticScope(library.references, project, applied)
  const shared = scope.filter((item) => !items.includes(item))
  const gallery = mode === 'pick' ? items : items.filter((item) => !excluded.includes(item.id))
  const missing = !task.trim()
    ? 'Say what you’re designing first.'
    : mode === 'pick' && scope.length > 0 && !selected.length
      ? 'Pick at least one image, or switch to Slopless picks.'
      : ''
  function reset() {
    select([])
    exclude([])
    setMode('auto')
    fail('')
  }
  // Each generated brief is saved once. Paging or changing its analysis updates that copy.
  function store(next: ReturnType<typeof makeBrief>, fresh: boolean, words = task) {
    if (!project || !library.briefs) return
    const state = kept.current
    if (fresh && (state.text !== next.portable.text || state.project !== project))
      state.id = crypto.randomUUID()
    state.text = next.portable.text
    state.project = project
    const { id } = state
    setStudioId(id)
    const body = {
      id,
      project,
      title: titleFor(words),
      task: words.trim(),
      text: next.portable.text,
      portable: next.portable,
      direction: next.direction.name,
      images: [
        ...next.matches.map(({ id, title }) => ({ id, title, preview: false })),
        ...next.project_candidates.map(({ id, title }) => ({ id, title, preview: true })),
      ],
      choices: { override, mode, selected, excluded },
    }
    const latest = () => state.id === id && state.text === next.portable.text
    keep('saving')
    // One at a time, so an earlier version never lands on top of a later one.
    state.last = state.last.then(async () => {
      try {
        onSaved(await api({ action: 'save-brief', brief: body }))
        if (latest()) keep('saved')
      } catch {
        if (latest()) keep('failed')
      }
    })
  }
  function generate(offset = 0, observations = analysis, fresh = false, words = task) {
    try {
      const generated = makeBrief(
        library.references,
        project,
        words.trim(),
        library.settings,
        override,
        observations,
        {
          ...(mode === 'pick' && selected.length
            ? { reference_ids: selected, reference_mode: 'only' }
            : {}),
          ...(mode === 'auto' && excluded.length ? { exclude_reference_ids: excluded } : {}),
          offset,
        },
      )
      show(generated)
      store(generated, fresh, words)
      onBrief(generated.matches)
      include(observations)
      fail('')
    } catch (e) {
      show(undefined)
      fail(e instanceof Error ? e.message : 'Please review your reference choices.')
    }
  }
  const gutApplies =
    !!library.settings.gutCheck?.enabled &&
    brief?.reference_mode !== 'only' &&
    brief?.direction.id === library.settings.defaultId
  if (brief) {
    const found = [...brief.matches, ...brief.project_candidates]
    const count = brief.matches.length + brief.candidate_count
    return (
      <div className="brief stack pad">
        <div className="line">
          <div>
            <h3 ref={result} tabIndex={-1}>
              Your brief
            </h3>
            <p className="helper">
              {project || 'General'} · {brief.direction.name}
            </p>
            {library.briefs && (
              <div className="brief-saved" aria-live="polite">
                {!project ? (
                  'Not saved. Choose a project under Edit task to keep this brief.'
                ) : keeping === 'saved' ? (
                  <>
                    <Check aria-hidden="true" />
                    Saved in
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => openProject(project)}
                    >
                      {project}
                    </button>
                  </>
                ) : keeping === 'failed' ? (
                  <>
                    Couldn’t save this brief.
                    <button type="button" className="text-link" onClick={() => store(brief, false)}>
                      Try again
                    </button>
                  </>
                ) : (
                  'Saving…'
                )}
              </div>
            )}
          </div>
          <button className="btn" onClick={() => show(undefined)}>
            Edit task
          </button>
        </div>
        <BriefText
          text={brief.portable.text}
          task={brief.portable.publication?.task ?? task.trim()}
        />
        {brief.needsName && (
          <ProductName
            room={1500 - task.trim().length}
            add={(name) => {
              const words = task.trim() + '\n' + nameField + name
              change(words)
              generate(brief.offset, analysis, false, words)
              result.current?.focus({ preventScroll: true })
            }}
          />
        )}
        <OpenInAgent names={agents} prompt={brief.prompt(mcpLibrary)} />
        <BriefDelivery
          brief={brief.portable}
          briefId={project && keeping === 'saved' ? studioId : undefined}
        >
          <BriefCopyButton kind="agent" value={brief.prompt(mcpLibrary)} />
        </BriefDelivery>
        <div className="brief-more">
          <details>
            <summary>
              <span>
                {!brief.matches.length && brief.candidate_count ? 'Project previews' : 'References'}
                <small>{count || 'None matched'}</small>
              </span>
              <span className="brief-thumbs" aria-hidden="true">
                {found.slice(0, 3).map((item) => (
                  <Artwork key={item.id} item={item} />
                ))}
              </span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="stack">
              {(count > 0 || gutApplies) && (
                <label className="opt">
                  <input
                    type="checkbox"
                    checked={analysis}
                    onChange={(e) => generate(brief.offset, e.target.checked)}
                  />
                  {gutApplies
                    ? 'Include image analysis and Gut Check preferences'
                    : 'Include image observations and colors'}
                </label>
              )}
              {!count && <p className="helper">No matching references. The direction leads.</p>}
              {brief.matches.map((m) => (
                <article key={m.id} className="recommendation">
                  <div className="sample">
                    <Artwork item={m} />
                  </div>
                  <div>
                    <h4>{m.title}</h4>
                    <p className="helper">{m.reason}</p>
                    {purposeLines(m.purpose).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {m.note && <p>{m.note}</p>}
                    {m.description && !measuredOnly(m) && (
                      <p className="helper whitespace-pre-line">{m.description}</p>
                    )}
                    {m.colors.length > 0 && (
                      <div className="colors">
                        {m.colors.map((c) => (
                          <i key={c} title={c} style={{ background: c }} />
                        ))}
                      </div>
                    )}
                    {m.source && (
                      <a href={m.source} target="_blank" rel="noreferrer">
                        Visit source <ArrowUpRight size={14} />
                      </a>
                    )}
                  </div>
                </article>
              ))}
              {brief.project_candidates.length > 0 && (
                <div className="project-previews" ref={previews} tabIndex={-1}>
                  {!!brief.matches.length && <h4>Project previews</h4>}
                  <p className="helper">
                    {brief.matches.length
                      ? 'More from ' + project + '. Use only what fits the task.'
                      : 'No direct matches. Your agent can still inspect these images from ' +
                        project +
                        '.'}{' '}
                    Pick these explicitly to include them in a download.
                  </p>
                  <div className="preview-grid">
                    {brief.project_candidates.map((item) => (
                      <figure key={item.id}>
                        <div className="sample">
                          <Artwork item={item} />
                        </div>
                        <figcaption>
                          <strong>{item.title}</strong>
                          {purposeLines(item.purpose).map((line) => (
                            <span key={line}>{line}</span>
                          ))}
                          {item.note && <span>{item.note}</span>}
                          {(item.description || item.colors.length > 0) && (
                            <details>
                              <summary>Observations</summary>
                              {item.description && !measuredOnly(item) && (
                                <span className="whitespace-pre-line">{item.description}</span>
                              )}
                              {item.colors.length > 0 && <span>{item.colors.join(' ')}</span>}
                            </details>
                          )}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                  {brief.candidate_count > previewLimit && (
                    <PreviewPages
                      total={brief.candidate_count}
                      offset={brief.offset}
                      move={(offset) => {
                        generate(offset)
                        previews.current?.focus({ preventScroll: true })
                        previews.current?.scrollIntoView({ block: 'start' })
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </details>
          <details>
            <summary>
              <span>
                Direction
                <small>
                  {brief.direction.name} · {brief.origin}
                </small>
              </span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="stack">
              {brief.direction.prefer && <p>{brief.direction.prefer}</p>}
              {brief.direction.avoid && <p>Avoid — {brief.direction.avoid}</p>}
              {brief.direction.decisions?.map((decision) => (
                <p key={decision}>Approved — {decision}</p>
              ))}
              {!!brief.direction.learned?.length && (
                <LearnedLines lines={brief.direction.learned} references={optionsFor(library)} />
              )}
              {brief.gut && <p>Gut Check · {gutSummary(brief.gut)}</p>}
              {!brief.direction.prefer &&
                !brief.direction.avoid &&
                !brief.direction.decisions?.length &&
                !brief.direction.learned?.length &&
                !brief.gut && <p>Nothing is written for this direction yet.</p>}
              <p className="helper">
                Your task and reference notes take priority over
                {brief.gut ? ' Gut Check suggestions.' : ' this direction.'}
              </p>
            </div>
          </details>
          <details>
            <summary>
              <span>Test with your agent</span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="stack">
              <p className="helper">
                Paste the test prompt into your connected agent to check that it receives this
                brief. It won’t change any files.
              </p>
              <div>
                <CopyButton value={brief.prompt(mcpLibrary, 'test')} label="Copy test prompt" />
              </div>
              <h4>What “Copy for connected agent” copies</h4>
              <code className="block">{brief.prompt(mcpLibrary)}</code>
            </div>
          </details>
        </div>
      </div>
    )
  }
  return (
    <div className={gallery.length > 0 ? 'brief-builder' : undefined}>
      <form
        className="stack pad"
        onSubmit={(e) => {
          e.preventDefault()
          if (!missing) generate(0, analysis, true)
        }}
      >
        {library.projects.length > 1 && (
          <label>
            Project
            <select
              value={project}
              onChange={(e) => {
                choose(e.target.value)
                reset()
              }}
            >
              <option value="">None · Direction only</option>
              {library.projects.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
        {library.settings.directions.length > 1 && (
          <>
            <label>
              Direction
              <select
                value={override}
                onChange={(e) => {
                  prefer(e.target.value)
                  reset()
                }}
              >
                <option value="">
                  {direction.name} · {origin}
                </option>
                {library.settings.directions.map((d) => (
                  <option key={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <p className="helper">Changing direction here affects only this brief.</p>
          </>
        )}
        <label>
          What are you designing?
          <textarea
            rows={3}
            required
            value={task}
            maxLength={1500}
            placeholder="A portfolio homepage for an architecture studio"
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <p className="helper">
          For the PDF, put the title and exact copy on their own lines starting with “Title:” and
          “Exact copy:”.
        </p>
        {items.length > 0 && (
          <ReferencePicker
            key={JSON.stringify([project, override])}
            items={items}
            shared={shared}
            direction={applied.name}
            mode={mode}
            selected={selected}
            excluded={excluded}
            setMode={(next) => {
              setMode(next)
              fail('')
            }}
            select={(ids) => {
              select(ids)
              fail('')
            }}
            exclude={(ids) => {
              exclude(ids)
              fail('')
            }}
          />
        )}
        {problem && <p role="alert">{problem}</p>}
        <SpecularButton
          type="submit"
          className="btn primary"
          disabled={!!missing}
          aria-describedby={missing ? 'brief-missing' : undefined}
        >
          Generate brief <ArrowRight />
        </SpecularButton>
        {missing && (
          <p id="brief-missing" className="helper brief-missing">
            {missing}
          </p>
        )}
      </form>
      {gallery.length > 0 && (
        <BriefGallery
          key={JSON.stringify(gallery.map((item) => item.id))}
          items={gallery}
          selected={mode === 'pick' ? selected : []}
          toggle={(id) => {
            // Picking an image here is choosing for yourself.
            select(
              mode === 'pick' && selected.includes(id)
                ? selected.filter((v) => v !== id)
                : [...selected.filter((v) => v !== id), id],
            )
            setMode('pick')
            fail('')
          }}
        />
      )}
    </div>
  )
}
