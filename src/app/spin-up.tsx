import './spin-up.css'
import { useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FileArchive,
  FolderUp,
  LoaderCircle,
  Plus,
  X,
} from 'lucide-react'
import { learnedLimit, type Direction } from '@/lib/directions'
import { measuredOnly, parts, same, type Part, type Reference } from '@/lib/model'
import { findings, spinUp } from '@/lib/profile'
import { GooeyNav } from './GooeyNav'
import { GlassSurface } from './GlassSurface'
import { ActionButton, Artwork, Brand, Modal, useAction, usePictures } from './shared'
import { Editor, NewProject } from './forms'
import { about } from './panel-about'
import { collect, collectionLimit } from './collection'
import { api, type State } from './client'

const everything = '',
  starred = '*'
const partHelp: Record<Part, string> = {
  Notes: 'What you wrote on your images.',
  Color: 'Palettes, contrast and where the accent lands.',
  Type: 'The character of the lettering.',
  Layout: 'Framing, scale and empty space.',
  Imagery: 'Light, texture and the kind of picture.',
  Mood: 'The feeling, and what creates it.',
  Details: 'The one or two things worth carrying over.',
}

// Pick references, check what applies, then hand the result to the direction editor to name.
export function SpinUp({
  library,
  project,
  updateLibrary,
  exit,
  review,
}: {
  library: State
  project: string
  updateLibrary: (change: (library: State) => State) => void
  exit: () => void
  review: (draft: Direction, back: () => void) => ReactNode
}) {
  const { references } = library
  const inFolder = (folder: string) =>
    references.filter((r) =>
      folder === everything ? true : folder === starred ? r.starred : r.project === folder,
    )
  const [folder, open] = useState(project)
  const [chosen, choose] = useState(
    () => new Set(project ? inFolder(project).map((r) => r.id) : []),
  )
  const [step, show] = useState<'choose' | 'check' | 'review'>(chosen.size ? 'check' : 'choose')
  const [checked, check] = useState<string[]>([])
  const [draft, setDraft] = useState<Direction>()
  const [incoming, bring] = useState<File[]>()
  const [notice, say] = useState('')
  const { run, pending, error } = useAction()
  const refs = references.filter((r) => chosen.has(r.id))
  const all = findings(refs)
  const lines = all.filter((f) => checked.includes(f.key))
  const visible = inFolder(folder)
  const allChosen = visible.length > 0 && visible.every((r) => chosen.has(r.id))

  function go(next: typeof step) {
    show(next)
    window.scrollTo(0, 0)
  }
  function toggle(ids: string[], on: boolean) {
    const next = new Set(chosen)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    choose(next)
  }
  function take(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return
    say('')
    run(async () => {
      const { files: images, left } = await collect(files)
      if (left) say(`Took the first ${collectionLimit}. Add the other ${left} as a second batch.`)
      bring(images)
    })
  }
  function spin() {
    const projects = new Set(refs.map((r) => r.project))
    const name = projects.size === 1 ? [...projects][0] : ''
    const taken = library.settings.directions.some((d) => same(d.name, name))
    setDraft(spinUp(refs, lines, taken ? '' : name))
    go('review')
  }
  if (step === 'review' && draft) return review(draft, () => go('check'))

  const choosing = step === 'choose'
  return (
    <div className="flow spin-up">
      <div className="flow-header">
        <Brand />
        <span>
          Step {choosing ? 1 : 2} of 3 <b>{choosing ? 'References' : 'What applies'}</b>
        </span>
        <button className="text-link" onClick={exit}>
          Cancel <X />
        </button>
      </div>
      <div id="flow-stage" tabIndex={-1}>
        <div className="pick-page">
          {choosing ? (
            <>
              <h1>Which references?</h1>
              <p>Pick a whole project or just a few images. Next, you’ll check what applies.</p>
              <div className="controls">
                <label className="folder-choice">
                  <select
                    aria-label="Show references from"
                    value={folder}
                    onChange={(e) => open(e.target.value)}
                  >
                    <option value={everything}>Library</option>
                    <option value={starred}>Starred</option>
                    {library.projects.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
                {visible.length > 0 && (
                  <button
                    className="btn"
                    onClick={() =>
                      toggle(
                        visible.map((r) => r.id),
                        !allChosen,
                      )
                    }
                  >
                    {allChosen ? 'Clear these ' : 'Select all '}
                    {visible.length}
                  </button>
                )}
                <span className="bring">
                  <label className="btn" aria-disabled={pending}>
                    <FolderUp /> {pending ? 'Opening…' : 'Add a folder'}
                    <input
                      type="file"
                      multiple
                      disabled={pending}
                      ref={(el) => el?.setAttribute('webkitdirectory', '')}
                      onChange={(e) => take(e.currentTarget)}
                    />
                  </label>
                  <label className="btn" aria-disabled={pending}>
                    <FileArchive /> Add images or a .zip
                    <input
                      type="file"
                      multiple
                      disabled={pending}
                      accept=".zip,image/png,image/jpeg,image/webp,image/svg+xml,image/gif,video/mp4"
                      onChange={(e) => take(e.currentTarget)}
                    />
                  </label>
                </span>
              </div>
              {(error || notice) && <p role={error ? 'alert' : 'status'}>{error || notice}</p>}
              <div className="pick-grid">
                {visible.map((r) => {
                  const on = chosen.has(r.id)
                  return (
                    <button
                      key={r.id}
                      aria-label={'Select ' + r.title}
                      aria-pressed={on}
                      onClick={() => toggle([r.id], !on)}
                    >
                      <div className="thumb">
                        <Artwork item={r} />
                        <i>{on ? <Check /> : <Plus />}</i>
                      </div>
                      <div>
                        <b>{r.title}</b>
                        <span>{r.project}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
              {!visible.length && (
                <p>
                  {folder === starred
                    ? 'Nothing is starred yet.'
                    : 'No references here yet. Add some to the project first.'}
                </p>
              )}
            </>
          ) : (
            <Checks
              refs={refs}
              all={all}
              checked={checked}
              check={check}
              vision={library.vision}
              change={() => go('choose')}
              described={(ref) =>
                updateLibrary((prev) => ({
                  ...prev,
                  references: prev.references.map((r) => (r.id === ref.id ? ref : r)),
                }))
              }
            />
          )}
        </div>
      </div>
      {incoming &&
        (library.projects.length ? (
          <Modal
            key="upload"
            title="Add these images"
            about={about.upload}
            icon="add"
            wide
            close={() => bring(undefined)}
          >
            <Editor
              draft={{
                project: library.projects.includes(folder) ? folder : library.projects[0],
                note: '',
                source: '',
                files: incoming,
              }}
              library={library}
              onProjectCreated={(name) =>
                updateLibrary((prev) => ({ ...prev, projects: [...prev.projects, name] }))
              }
              close={() => bring(undefined)}
              done={(added, result) => {
                updateLibrary((prev) => ({ ...prev, references: [...added, ...prev.references] }))
                toggle(
                  added.map((r) => r.id),
                  true,
                )
                open(added[0].project)
                if (result !== 'partial') bring(undefined)
              }}
            />
          </Modal>
        ) : (
          <Modal
            key="project"
            title="Create a project for these images"
            about={about.project}
            icon="folder"
            close={() => bring(undefined)}
          >
            <NewProject done={(name) => updateLibrary((prev) => ({ ...prev, projects: [name] }))} />
          </Modal>
        ))}
      <GlassSurface className="pick-bar" depth={34}>
        <div className="selection-count" aria-live="polite">
          <span>{choosing ? chosen.size + ' selected' : lines.length + ' checked'}</span>
          {!choosing && lines.length >= learnedLimit && <small>That’s the most it can hold</small>}
        </div>
        {choosing ? (
          <ActionButton disabled={!chosen.size} onClick={() => go('check')}>
            Continue <ArrowRight />
          </ActionButton>
        ) : (
          <ActionButton disabled={!lines.length} onClick={spin}>
            Spin up a profile <ArrowRight />
          </ActionButton>
        )}
      </GlassSurface>
    </div>
  )
}

function Checks({
  refs,
  all,
  checked,
  check,
  vision,
  change,
  described,
}: {
  refs: Reference[]
  all: ReturnType<typeof findings>
  checked: string[]
  check: (keys: string[]) => void
  vision: boolean
  change: () => void
  described: (ref: Reference) => void
}) {
  const urls = usePictures(refs)
  const { run, pending, error } = useAction()
  const [read, count] = useState(0)
  const available = parts.filter((p) => all.some((f) => f.part === p))
  const [chosenPart, setPart] = useState<Part>()
  const part = chosenPart && available.includes(chosenPart) ? chosenPart : available[0]
  const unread = refs.filter(measuredOnly)
  const live = all.filter((f) => checked.includes(f.key))
  const full = live.length >= learnedLimit
  function describe() {
    count(0)
    run(async () => {
      for (const [i, r] of unread.entries()) {
        count(i + 1)
        described(await api({ action: 'describe', id: r.id }))
      }
    })
  }
  return (
    <>
      <h1>Check what applies.</h1>
      <p>Each line comes from the images beside it. Only what you check goes into the profile.</p>
      <div className="check-top">
        <button className="text-link" disabled={pending} onClick={change}>
          <ArrowLeft /> {refs.length} {refs.length === 1 ? 'reference' : 'references'} · Change
        </button>
      </div>
      {unread.length > 0 && (
        <div className="unread">
          <p>
            {unread.length === refs.length
              ? 'These images only have their colors saved.'
              : unread.length +
                ' of these images only ' +
                (unread.length === 1 ? 'has its' : 'have their') +
                ' colors saved.'}{' '}
            {vision
              ? 'Describe them to see type, layout and mood too. This sends them to OpenAI and counts toward your AI limit.'
              : 'Add a note to them to give this step more to work with.'}
          </p>
          {vision && (
            <button className="btn" disabled={pending} onClick={describe}>
              {pending && <LoaderCircle className="spin" />}
              {pending
                ? 'Describing ' + read
                : 'Describe ' + (unread.length === 1 ? '1 image' : unread.length + ' images')}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      {part ? (
        <>
          <div className="part-scroll">
            <GooeyNav className="project-tabs" label="Parts of your references" active={part}>
              {available.map((p) => {
                const n = live.filter((f) => f.part === p).length
                return (
                  <button key={p} aria-pressed={p === part} onClick={() => setPart(p)}>
                    {p}
                    {n > 0 && <span aria-label={n + ' checked'}>{n}</span>}
                  </button>
                )
              })}
            </GooeyNav>
          </div>
          <p className="helper">{partHelp[part]}</p>
          <div className="finding-list">
            {all
              .filter((f) => f.part === part)
              .map((f) => {
                const on = checked.includes(f.key)
                const items = f.from.flatMap((id) => refs.find((r) => r.id === id) ?? [])
                const colors = part === 'Color' && !f.shared ? items[0]?.colors.slice(0, 5) : []
                return (
                  <label key={f.key} className="finding" data-shared={f.shared || undefined}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && full}
                      onChange={() =>
                        check(on ? checked.filter((k) => k !== f.key) : [...checked, f.key])
                      }
                    />
                    <span className="finding-art" aria-hidden="true">
                      {items.slice(0, f.shared ? 4 : 1).map((r) => (
                        <span key={r.id}>{urls[r.id] && <img src={urls[r.id]} alt="" />}</span>
                      ))}
                    </span>
                    <span className="finding-text">
                      <span>{f.text}</span>
                      {!!colors?.length && (
                        <span className="swatches" aria-hidden="true">
                          {colors.map((c) => (
                            <i key={c} style={{ background: c }} />
                          ))}
                        </span>
                      )}
                      <small>{f.shared ? 'Repeats across your images' : items[0]?.title}</small>
                    </span>
                  </label>
                )
              })}
          </div>
        </>
      ) : (
        <p>These images don’t say much yet. Add a note to one, or pick others.</p>
      )}
    </>
  )
}
