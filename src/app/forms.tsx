import SpecularButton from './SpecularButton'
import { track } from './analytics'
import { useEffect, useRef, useState } from 'react'
import { Upload, Trash2, ArrowUpRight, ArrowRight, Plus } from 'lucide-react'
import {
  type Invite,
  type Reference,
  cleanTags,
  aspects,
  purposeLines,
  unfiledProject,
} from '@/lib/model'
import { resolveDirection } from '@/lib/directions'
import { gutSummary } from '@/lib/gut-check'
import { makeBrief } from '@/lib/brief'
import { referenceScope, selectionLimit, previewLimit } from '@/lib/selection'
import { api, mcpLibrary, message, type State } from './client'
import { ActionButton, Artwork, Modal, ProjectSelect, useAction, CopyButton } from './shared'

export type Draft = Invite & { token?: string; files?: File[]; showSource?: boolean }
function basename(file?: File) {
  return (
    file?.name
      .replace(/\.[^.]+$/, '')
      .trim()
      .slice(0, 100) || (file ? 'Untitled' : '')
  )
}

function selection(files: File[]) {
  const valid = files.filter(
    (file) =>
      ['image/png', 'image/jpeg'].includes(file.type) && file.size > 0 && file.size <= 4_194_304,
  )
  const skipped = files.length - valid.length
  return {
    files: valid,
    warning: skipped ? `Skipped ${skipped}. Choose PNG or JPEG files up to 4 MB each.` : '',
  }
}

export function Editor({
  onProjectCreated,
  item,
  library,
  draft,
  done,
  close,
}: {
  onProjectCreated: (name: string) => void
  item?: Reference
  library: State
  draft: Draft
  done: (refs: Reference[], result?: 'deleted' | 'partial') => void
  close: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [focus, setFocus] = useState(item?.purpose?.focus ?? [])
  const [project, choose] = useState(item?.project || draft.project)
  const [{ files, warning }, setSelection] = useState(() => selection(draft.files ?? []))
  const file = files[0]
  const batch = files.length > 1
  const [preview, url] = useState(''),
    [title, name] = useState(item?.title || basename(file))
  const [remove, confirm] = useState(false),
    [zoom, expand] = useState(false)
  const [progress, setProgress] = useState(0)
  const { error, pending, run, clearError } = useAction()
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
      setSelection({ files: [], warning: 'This link accepts one image.' })
      return
    }
    const next = selection(Array.from(list))
    setSelection(next)
    if (batch || next.files.length > 1 || !title || title === basename(file))
      name(basename(next.files[0]))
  }
  useEffect(() => {
    if (!file) return
    const path = URL.createObjectURL(file)
    url(path)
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
          inspirationOnly: data.has('inspirationOnly'),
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
                description: data.get('description'),
              },
            })
            done([next])
          } else {
            if (!file) throw Error('Choose a screenshot first.')
            if (purposeLines(purpose).length) data.set('purpose', JSON.stringify(purpose))
            data.set('project', project)
            data.set('tags', JSON.stringify(tags))
            if (draft.token) data.set('upload', draft.token)
            // Keep each request within the per-image limit, even for Select All.
            const saved: Reference[] = []
            const failed: File[] = []
            let failure = ''
            for (const [index, image] of files.entries()) {
              if (closed.current) break
              setProgress(index + 1)
              data.set('image', image)
              data.set('title', batch ? basename(image) : title)
              try {
                saved.push(await api(data))
                track('reference_saved', draft.token ? 'mcp' : 'web')
              } catch (err) {
                failed.push(image)
                failure ||= message(err)
              }
            }
            if (saved.length) done(saved, failed.length || closed.current ? 'partial' : undefined)
            if (failed.length) {
              setSelection({ files: failed, warning: '' })
              if (batch) name(basename(failed[0]))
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
          {item ? (
            <button
              type="button"
              className={'fullimage ' + (zoom ? 'zoom' : '')}
              aria-label="Toggle image size"
              onClick={() => expand(!zoom)}
            >
              <Artwork item={item} />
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
                accept="image/png,image/jpeg"
                multiple={!draft.token}
                onChange={(e) => {
                  attach(e.currentTarget.files)
                  e.currentTarget.value = ''
                }}
              />
              {file && preview ? (
                <>
                  <img alt="Selected screenshot" src={preview} />
                  <span>{batch ? 'Change selection' : 'Choose another image'}</span>
                </>
              ) : (
                <>
                  <Upload size={28} />
                  <b>{draft.token ? 'Choose a screenshot' : 'Choose one or more images'}</b>
                  <span>Click, drop or paste PNG or JPEG files up to 4 MB each.</span>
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
              <b>{files.length} images selected</b>
              <p className="helper">
                Each filename becomes a title. The details below apply to all selected images.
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
                  name="inspirationOnly"
                  defaultChecked={item?.purpose?.inspirationOnly}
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
                  name="description"
                  rows={4}
                  maxLength={1600}
                  defaultValue={item.description}
                />
              </label>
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
                    key={batch ? 'batch' : 'single'}
                    type="checkbox"
                    name="vision"
                    value="true"
                  />
                  Send {batch ? 'all selected images' : 'this screenshot'} to OpenAI for layout and
                  type analysis
                </label>
              )}
              <p className="helper">
                Slopless measures colors and proportions.{' '}
                {library.vision
                  ? 'Vision analysis is optional.'
                  : 'No image is sent to an AI service during upload.'}
              </p>
            </>
          )}
          {(error || warning) && <p role="alert">{error || warning}</p>}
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
              {pending ? pendingLabel : saveLabel}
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
        <Modal title="New project" close={() => setCreating(false)}>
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
  const others = library.projects.filter((p) => p !== project)
  const unfiled = unfiledProject(library.projects, project)
  const purge = deleting && count > 0 && mode === 'purge'
  const label = count === 1 ? '1 reference' : count + ' references'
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
                  mode: count ? mode : 'empty',
                  moveTo: mode === 'move' ? moveTo : undefined,
                  confirmedIds: purge ? ids : undefined,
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
              The project and all its images and notes will be permanently deleted ({label}). This
              can’t be undone.
            </p>
          ) : count ? (
            <fieldset className="delete-options" disabled={pending}>
              <legend>
                {count === 1
                  ? 'What should happen to this reference?'
                  : 'What should happen to these ' + label + '?'}
              </legend>
              {(['keep', 'move', 'purge'] as const).map((value) => {
                const title = {
                  keep: 'Keep references',
                  move: 'Move references',
                  purge: 'Delete everything',
                }[value]
                const detail = {
                  keep: 'Save images and notes in ' + unfiled + '.',
                  move: others.length
                    ? 'Choose another project.'
                    : 'Create a second project to move them.',
                  purge: 'Permanently remove images and notes.',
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
              className={confirming || !count ? 'btn primary danger-bg' : 'btn primary'}
              type="submit"
              disabled={pending || (!!count && mode === 'move' && !moveTo)}
            >
              {confirming
                ? 'Permanently delete'
                : purge
                  ? 'Review deletion'
                  : !count
                    ? 'Delete project'
                    : mode === 'move'
                      ? 'Move and delete project'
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

function BriefDome({
  items,
  selected,
  toggle,
}: {
  items: Reference[]
  selected: string[]
  toggle: (id: string) => void
}) {
  const [angle, rotate] = useState([0, 0])
  const [playing, play] = useState(false)
  const frame = useRef(0)
  const drag = useRef<{ x: number; y: number; id: number; time: number; speed: number } | null>(
    null,
  )
  const moved = useRef(false)
  const single = items.length === 1
  const rows = items.length >= 4 ? 2 : 1
  const step = rows === 2 ? 37 : 48

  function stop() {
    cancelAnimationFrame(frame.current)
    play(false)
  }
  function spin(speed: number, glide: boolean) {
    cancelAnimationFrame(frame.current)
    let last = performance.now()
    function tick(now: number) {
      const dt = Math.min(50, Math.max(0, now - last))
      last = now
      const delta = speed * dt
      rotate(([x, y]) => [x + delta, y])
      if (glide) speed *= Math.exp(-dt / 260)
      if (Math.abs(speed) > 0.002) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    if (!single && !preference.matches) play(true)
    preference.addEventListener('change', stop)
    return () => {
      preference.removeEventListener('change', stop)
      cancelAnimationFrame(frame.current)
    }
  }, [single])
  useEffect(() => {
    if (playing) spin(-0.004, false)
  }, [playing])

  // Keep only the visible arc and its two neighbors mounted. Each column
  // advances by one item per row, wrapping in either direction.
  const center = Math.round(-angle[0] / step)
  const tiles = Array.from({ length: single ? 1 : 5 * rows }, (_, i) => {
    const column = single ? 0 : center + Math.floor(i / rows) - 2
    const row = i % rows
    const index = column * rows + row
    const item = items[((index % items.length) + items.length) % items.length]
    const x = column * step + angle[0] + (row ? 6 : 0)
    const y = rows === 1 ? 0 : (row - 0.5) * 37
    return { item, index, x, y }
  })
  return (
    <section className="brief-dome" aria-label="Brief references">
      <div
        className="dome-window"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          stop()
          moved.current = false
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            id: e.pointerId,
            time: e.timeStamp,
            speed: 0,
          }
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const start = drag.current
          if (!start || start.id !== e.pointerId || single) return
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y
          if (!moved.current && Math.hypot(dx, dy) < 5) return
          // A long swipe may rotate the original tile out of the mounted arc.
          if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId)
          moved.current = true
          const scale = 95 / e.currentTarget.clientWidth
          const speed = (dx * scale) / Math.max(8, e.timeStamp - start.time)
          start.speed = Math.max(-0.45, Math.min(0.45, speed * 0.65 + start.speed * 0.35))
          rotate(([x, y]) => [x + dx * scale, Math.max(-16, Math.min(16, y + dy * scale))])
          start.x = e.clientX
          start.y = e.clientY
          start.time = e.timeStamp
        }}
        onPointerUp={(e) => {
          const start = drag.current
          if (!start || start.id !== e.pointerId) return
          drag.current = null
          if (
            moved.current &&
            e.timeStamp - start.time < 90 &&
            !matchMedia('(prefers-reduced-motion: reduce)').matches
          )
            spin(start.speed, true)
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget && drag.current?.id === e.pointerId) drag.current = null
        }}
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || single) return
          e.preventDefault()
          stop()
          const next = center + (e.key === 'ArrowRight' ? 1 : -1)
          rotate([-next * step, 0])
          const row = Number((e.target as HTMLElement).dataset.row)
          e.currentTarget
            .querySelector<HTMLButtonElement>(`[data-index="${next * rows + row}"]`)
            ?.focus({ preventScroll: true })
        }}
      >
        {tiles.map(({ item, index, x, y }) => {
          const position = selected.indexOf(item.id)
          const blocked = position < 0 && selected.length >= selectionLimit
          const central = Math.floor(index / rows) === center
          return (
            <button
              key={index}
              type="button"
              title={item.title}
              data-index={index}
              data-row={y > 0 ? 1 : 0}
              tabIndex={central ? 0 : -1}
              aria-label={'Include ' + item.title}
              aria-pressed={position >= 0}
              aria-disabled={blocked}
              onClick={(e) => {
                if (!blocked && (!e.detail || !moved.current)) toggle(item.id)
              }}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) stop()
              }}
              style={{
                visibility: Math.abs(x) > 66 ? 'hidden' : 'visible',
                transform: `translate(-50%,-50%) translateZ(50cqw) rotateX(${angle[1]}deg) rotateY(${-x}deg) rotateX(${y}deg) translateZ(-88cqw)`,
                width: single ? '95%' : rows === 1 ? '73%' : '53%',
              }}
            >
              <Artwork item={item} />
              {position >= 0 && <b>{position + 1}</b>}
            </button>
          )
        })}
      </div>
      <div className="dome-caption">
        <span>
          {selected.length
            ? selected.length + ' selected'
            : single
              ? 'Tap to select'
              : 'Swipe to explore · Tap to select'}
        </span>
        {!single && (
          <button
            type="button"
            className="text-link"
            aria-label={playing ? 'Pause rotation' : 'Play rotation'}
            onClick={() => (playing ? stop() : play(true))}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>
    </section>
  )
}

function ReferencePicker({
  items,
  selected,
  excluded,
  onChange,
}: {
  items: Reference[]
  selected: string[]
  excluded: string[]
  onChange: (selected: string[], excluded: string[]) => void
}) {
  const [filter, search] = useState('')
  const [open, expand] = useState(false)
  const [offset, move] = useState(0)
  const filtered = items.filter((r) =>
    [r.title, r.note, ...purposeLines(r.purpose), ...r.tags]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  )
  function toggle(id: string, omit: boolean) {
    const picks = selected.filter((v) => v !== id)
    const skips = excluded.filter((v) => v !== id)
    if (omit && !excluded.includes(id)) skips.push(id)
    if (!omit && !selected.includes(id)) picks.push(id)
    onChange(picks, skips)
  }
  return (
    <details
      className="extra-fields reference-picker"
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        Choose references{' '}
        <span>
          {selected.length || excluded.length
            ? selected.length + ' selected · ' + excluded.length + ' excluded'
            : items.length + ' available'}
        </span>
      </summary>
      <p className="helper">Select images in order, or leave the choice to Slopless.</p>
      {items.length > previewLimit && (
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
      {!filtered.length && <p role="status">No references found. Try another search.</p>}
      {open &&
        filtered.slice(offset, offset + previewLimit).map((item) => {
          const position = selected.indexOf(item.id)
          const omitted = excluded.includes(item.id)
          return (
            <div key={item.id} className="pick-row">
              <button
                type="button"
                aria-label={'Select ' + item.title}
                aria-pressed={position !== -1}
                disabled={position === -1 && selected.length >= selectionLimit}
                onClick={() => toggle(item.id, false)}
              >
                <span className="sample">
                  <Artwork item={item} />
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.project}</small>
                </span>
                <span className="pick-number">{position === -1 ? '' : position + 1}</span>
              </button>
              <button
                type="button"
                aria-label={'Exclude ' + item.title}
                aria-pressed={omitted}
                disabled={!omitted && excluded.length >= selectionLimit}
                onClick={() => toggle(item.id, true)}
              >
                {omitted ? 'Excluded' : 'Exclude'}
              </button>
            </div>
          )
        })}
      {filtered.length > previewLimit && (
        <PreviewPages total={filtered.length} offset={offset} move={move} />
      )}
      {(selected.length >= selectionLimit || excluded.length >= selectionLimit) && (
        <p role="status">
          Up to {selectionLimit} selections and {selectionLimit} exclusions per brief.
        </p>
      )}
      {(selected.length > 0 || excluded.length > 0) && (
        <button type="button" className="text-link" onClick={() => onChange([], [])}>
          Clear choices
        </button>
      )}
    </details>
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

export function Brief({
  library,
  start,
  initial,
  reference,
  onBrief,
}: {
  library: State
  start: string
  initial: string
  reference?: Reference
  onBrief: (matches: Reference[]) => void
}) {
  const [project, choose] = useState(library.projects.length === 1 ? library.projects[0] : start),
    [task, change] = useState(''),
    [brief, show] = useState<ReturnType<typeof makeBrief>>()
  const [override, prefer] = useState(initial)
  const [analysis, include] = useState(true)
  const [selected, select] = useState<string[]>(reference ? [reference.id] : [])
  const [excluded, exclude] = useState<string[]>([])
  const [only, setOnly] = useState(!reference)
  const [problem, fail] = useState('')
  const result = useRef<HTMLHeadingElement>(null)
  const previews = useRef<HTMLDivElement>(null)
  const showing = !!brief
  useEffect(() => {
    if (!showing) return
    result.current?.closest('dialog')?.scrollTo(0, 0)
    result.current?.focus({ preventScroll: true })
  }, [showing])
  const { direction, origin } = resolveDirection(library.settings, project)
  const items = referenceScope(
    library.references,
    project,
    resolveDirection(library.settings, project, override).direction,
  )
  function choices(ids: string[], skips: string[]) {
    select(ids)
    exclude(skips)
    fail('')
    if (!ids.length) setOnly(true)
  }
  function generate(offset = 0, observations = analysis) {
    try {
      const generated = makeBrief(
        library.references,
        project,
        task.trim(),
        library.settings,
        override,
        observations,
        {
          ...(selected.length
            ? { reference_ids: selected, reference_mode: only ? 'only' : 'prefer' }
            : {}),
          ...(excluded.length ? { exclude_reference_ids: excluded } : {}),
          offset,
        },
      )
      show(generated)
      onBrief(generated.matches)
      include(observations)
      fail('')
    } catch (e) {
      show(undefined)
      fail(e instanceof Error ? e.message : 'Please review your reference choices.')
    }
  }
  if (brief)
    return (
      <div className="brief stack pad">
        <div className="line">
          <div>
            <p className="helper">{project || 'General'}</p>
            <h3 ref={result} tabIndex={-1}>
              {task}
            </h3>
          </div>
          <button className="btn" onClick={() => show(undefined)}>
            Edit task
          </button>
        </div>
        <div className="line">
          <h3>
            {brief.direction.name} · {brief.origin}
          </h3>
          <CopyButton value={brief.prompt(mcpLibrary)} label="Copy prompt" />
        </div>
        {brief.gut && <p>Gut Check · {gutSummary(brief.gut)}</p>}
        {reference && (
          <p className="helper">
            Your task, Direction and reference notes take priority over Gut Check suggestions.
          </p>
        )}
        {brief.direction.prefer && <p>{brief.direction.prefer}</p>}
        {brief.direction.avoid && <p>Avoid — {brief.direction.avoid}</p>}
        {brief.direction.decisions?.map((decision) => (
          <p key={decision}>Approved — {decision}</p>
        ))}
        <h3>
          {!brief.matches.length && brief.candidate_count ? 'Project previews' : 'References'}
        </h3>
        {(brief.matches.length > 0 ||
          brief.candidate_count > 0 ||
          (library.settings.gutCheck?.enabled && brief.reference_mode !== 'only')) && (
          <label className="opt">
            <input
              type="checkbox"
              checked={analysis}
              onChange={(e) => generate(brief.offset, e.target.checked)}
            />
            {library.settings.gutCheck?.enabled && brief.reference_mode !== 'only'
              ? 'Include image analysis and Gut Check preferences'
              : 'Include image observations and colors'}
          </label>
        )}
        {!brief.matches.length && !brief.candidate_count && (
          <p className="helper">No matching references. Use the direction and checks below.</p>
        )}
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
              {m.description && <p className="helper">{m.description}</p>}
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
            {!!brief.matches.length && <h3>Project previews</h3>}
            <p className="helper">
              {brief.matches.length
                ? 'More from ' + project + '. Use only what fits the task.'
                : 'No direct matches. Your agent can still inspect these images from ' +
                  project +
                  '.'}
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
                        {item.description && <span>{item.description}</span>}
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
        <h3>Design checks</h3>
        {brief.checks.map((g) => (
          <section key={g.name}>
            <h4>{g.name}</h4>
            <p>{g.advice}</p>
          </section>
        ))}
        <div className="line">
          <h3>Plain text</h3>
          <CopyButton value={brief.text} label="Copy brief" />
        </div>
        <details>
          <summary>Read full brief</summary>
          <pre>{brief.text}</pre>
        </details>
        <div className="line">
          <h3>Ask your connected agent</h3>
          <CopyButton value={brief.prompt(mcpLibrary, 'test')} label="Copy test prompt" />
        </div>
        <p className="helper">
          Paste the test prompt into your coding agent to check this brief without changing
          files.
        </p>
        <p className="helper">
          The prompt includes your task and the reference IDs on this page. Slopless checks the
          selection when your agent opens it.
        </p>
        <details>
          <summary>View prompt</summary>
          <code className="block">{brief.prompt(mcpLibrary)}</code>
        </details>
      </div>
    )
  return (
    <div
      className={items.some((item) => !excluded.includes(item.id)) ? 'brief-builder' : undefined}
    >
      <form
        className="stack pad"
        onSubmit={(e) => {
          e.preventDefault()
          if (task.trim()) generate()
        }}
      >
        {library.projects.length > 1 && (
          <label>
            Project
            <select
              value={project}
              onChange={(e) => {
                choose(e.target.value)
                choices([], [])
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
                  choices([], [])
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
        {items.length > 0 && (
          <ReferencePicker
            key={JSON.stringify([project, override])}
            items={items}
            selected={selected}
            excluded={excluded}
            onChange={choices}
          />
        )}
        {selected.length > 0 && (
          <label className="opt">
            <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
            Use only my selections
          </label>
        )}
        {problem && <p role="alert">{problem}</p>}
        <SpecularButton type="submit" className="btn primary" disabled={!task.trim()}>
          Generate brief <ArrowRight />
        </SpecularButton>
      </form>
      {items.some((item) => !excluded.includes(item.id)) && (
        <BriefDome
          key={JSON.stringify([project, override, excluded])}
          items={items.filter((item) => !excluded.includes(item.id))}
          selected={selected}
          toggle={(id) =>
            choices(
              selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id],
              excluded,
            )
          }
        />
      )}
    </div>
  )
}
