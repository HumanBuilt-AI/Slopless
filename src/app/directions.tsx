import { BriefDelivery } from './brief-delivery'
import { ReferenceTransform } from './reference-transform'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Plus,
  Pencil,
  ChevronDown,
  CirclePlay,
  Search,
  X,
  Unplug,
  Trash2,
} from 'lucide-react'
import {
  type Direction,
  type Settings,
  optionsFor,
  approvedDecisions,
  aspects,
  resolveDirection,
} from '@/lib/directions'
import { purposeLines, same, type Reference } from '@/lib/model'
import { gutPreferences, gutSummary } from '@/lib/gut-check'
import { makeBrief } from '@/lib/brief'
import { pointOfView } from '@/lib/point-of-view'
import { Editor, NewProject } from './forms'
import { about } from './panel-about'
import { AppIcon } from './app-icon'
import { PosterPreview } from './point-of-view'
import { GutLines, LearnedLines } from './evidence'
import { GlassSurface } from './GlassSurface'
import { ActionButton, Artwork, Brand, BriefCopyButton, Modal, useAction } from './shared'
import { api, mcpLibrary, type State } from './client'

export type SaveSettings = (settings: Settings) => void
type Props = { library: State; save: SaveSettings }

export function ProjectDirection({
  library,
  project,
  save,
  spinUp,
}: { project: string; spinUp?: () => void } & Props) {
  const s = library.settings
  const assigned = s.assignments.find((a) => a.project === project)
  const [rules, setRules] = useState(assigned?.guidelines || '')
  const [notice, setNotice] = useState('')
  function persist(directionId?: string, guidelines?: string) {
    const assignments = s.assignments.filter((a) => a.project !== project)
    if (directionId || guidelines) assignments.push({ project, directionId, guidelines })
    run(async () => save(await api({ action: 'directions', settings: { ...s, assignments } })))
  }
  const { pending, run, error } = useAction()
  return (
    <div className="project-choice">
      <label>
        Design direction
        <select
          aria-label="Design direction"
          value={assigned?.directionId ?? ''}
          disabled={pending}
          onChange={(e) => {
            const directionId = e.target.value
            persist(directionId || undefined, assigned?.guidelines)
          }}
        >
          <option value="">Default · {resolveDirection(s, '').direction.name}</option>
          {s.directions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
      <span aria-live="polite">
        {pending
          ? 'Saving…'
          : assigned?.directionId
            ? 'Briefs for this project use this direction.'
            : 'Briefs use your workspace default.'}
      </span>
      {spinUp && (
        <button className="text-link" onClick={spinUp}>
          Spin up a profile from these references <ArrowRight />
        </button>
      )}
      <details className="project-guidelines">
        <summary>Brand guidelines{assigned?.guidelines ? ' · Saved' : ''}</summary>
        <div className="stack">
          <label>
            Project requirements
            <textarea
              rows={6}
              maxLength={12000}
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              placeholder="Palette, typography, layout, photography and voice"
            />
          </label>
          <p className="helper">
            These rules take priority over your Direction. Start a line with [social], [print] or
            [web] to use it only for that medium. Include only text you want to share. For swatches
            and specimens, use one line per item, such as “Color: Ink #202020” or “Typeface: Inter |
            Body, 16 px”.
          </p>
          <label>
            Append text, Markdown or design tokens
            <input
              type="file"
              accept=".md,.txt,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                if (file.size > 48000 || !/\.(txt|md|json)$/i.test(file.name))
                  return setNotice('Choose a shorter text, JSON or Markdown file.')
                try {
                  const added = (rules + '\n' + file.name + '\n' + (await file.text())).trim()
                  if (added.length > 12000 || added.includes('\0'))
                    return setNotice('Choose plain text that fits within 12,000 characters.')
                  setRules(added)
                  setNotice('Review the imported text before saving.')
                } catch {
                  setNotice('Could not read this file. Paste the relevant lines instead.')
                }
              }}
            />
          </label>
          {notice && <p role="status">{notice}</p>}
          <button
            type="button"
            className="btn"
            disabled={pending || rules.trim() === (assigned?.guidelines || '')}
            onClick={() => {
              setNotice('')
              persist(assigned?.directionId, rules.trim() || undefined)
            }}
          >
            Save guidelines
          </button>
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Directions({
  library,
  author,
  gutCheck,
  edit,
  brief,
  pointOfView: openPointOfView,
}: {
  library: State
  author?: string
  gutCheck: () => void
  edit: (d?: Direction) => void
  brief: (name: string) => void
  pointOfView: (id: string) => void
}) {
  const s = library.settings
  const refs = optionsFor(library)
  const prefs = gutPreferences(s.gutCheck)
  const learned = gutSummary(prefs)
  const proven = [...(prefs?.favor ?? []), ...(prefs?.usability ?? [])]
  // The default direction shows its own poster instead of a stack of pictures.
  const main = useMemo(
    () => pointOfView(library, s, resolveDirection(s, '').direction),
    [library, s],
  )
  return (
    <div className="direction-list">
      <p>
        A direction tells your agent what to borrow and what to avoid. Set a default, then switch it
        for a project or a single brief. Spin up a profile to make one from references you’ve saved.
      </p>
      {s.directions.map((d) => {
        const assigned = s.assignments.filter((a) => a.directionId === d.id).map((a) => a.project)
        const items = d.picks
          .map((p) => refs.find((r) => r.id === p.id))
          .filter((r): r is Reference => !!r)
        return (
          <article key={d.id}>
            {main.ready && s.defaultId === d.id ? (
              <button
                className="mini-poster"
                onClick={() => openPointOfView(d.id)}
                aria-label={'See the poster for ' + d.name}
              >
                <PosterPreview pov={main} author={author} />
              </button>
            ) : (
              <button
                className="mini-set"
                onClick={() => edit(d)}
                aria-label={'Edit references for ' + d.name}
              >
                {items.length ? (
                  items.slice(0, 3).map((r) => <Artwork key={r.id} item={r} />)
                ) : (
                  <Plus />
                )}
              </button>
            )}
            <div className="summary">
              <h2>
                {d.name} {s.defaultId === d.id && <span>Default</span>}
              </h2>
              <p>
                {d.prefer ||
                  d.learned?.map((l) => l.text.replace(/[^.!?…]$/, '$&.')).join(' ') ||
                  (!items.length
                    ? 'Choose references or describe how you like to design.'
                    : items.map((r) => r.title).join(' · '))}
              </p>
              <small>
                {items.length} {items.length === 1 ? 'reference' : 'references'}
                {assigned.length ? ' · ' + assigned.join(', ') : ''}
              </small>
              {!!d.learned?.length && (
                <details className="behind">
                  <summary>
                    {d.learned.length} {d.learned.length === 1 ? 'line' : 'lines'} from your
                    references
                  </summary>
                  <LearnedLines lines={d.learned} references={refs} />
                </details>
              )}
              {s.defaultId === d.id && (
                <div className="learned">
                  {learned && <span>Learned from Gut Check · {learned}</span>}
                  {!!s.gutEvidence?.length && proven.length > 0 && (
                    <details className="behind">
                      <summary>Designs behind this</summary>
                      <GutLines traits={proven} examples={s.gutEvidence} />
                    </details>
                  )}
                  <button className="text-link" onClick={gutCheck}>
                    {s.gutCheck ? 'Keep rating' : 'Teach it what you like with Gut Check'}
                    <ArrowRight />
                  </button>
                </div>
              )}
            </div>
            <div className="actions">
              <button className="btn" onClick={() => openPointOfView(d.id)}>
                <AppIcon name="clapper" />
                Point of View
              </button>
              <button className="btn" onClick={() => edit(d)}>
                <Pencil />
                Edit
              </button>
              <button className="btn" onClick={() => brief(d.name)}>
                Use in brief
                <ArrowUpRight />
              </button>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function Fan() {
  return (
    <div className="fan" aria-hidden="true">
      <div className="print ocean">
        <strong>Tidal®</strong>
        <small>OCEAN RESEARCH</small>
      </div>
      <div className="print lilac">
        <strong>goodside</strong>
        <div />
      </div>
      <div className="print landscape">
        <strong>Wildland</strong>
        <small>FIELD JOURNAL &nbsp; 01</small>
      </div>
      <div className="print event">
        <strong>Offset®</strong>
        <svg viewBox="-280 -280 560 560" fill="none" stroke="currentColor" strokeWidth="6">
          {Array.from({ length: 30 }, (_, i) => (
            <ellipse
              key={i}
              cx="0"
              cy="100"
              rx="78"
              ry="169"
              transform={'rotate(' + i * 12 + ')'}
            />
          ))}
        </svg>
        <small>DESIGN & SOUND &nbsp; ↗</small>
      </div>
      <div className="print forma">
        <strong>Forma</strong>
        <div />
        <small>
          ARCHITECTURE <span>01 — 09</span>
        </small>
      </div>
    </div>
  )
}
function Walkthrough({ start }: { start: () => void }) {
  const [i, change] = useState(0)
  const slides = [
    [
      'Pick a reference.',
      'This studio site uses a big wordmark and a black and white photograph. You might only like the type.',
    ],
    [
      'Point out what works.',
      'Choose Typography and add a note. Your direction tells the agent which details matter.',
    ],
    [
      'Preview your brief.',
      'Review your references, notes and design checks. Copy the brief into Claude or Codex, or ask your connected agent to fetch it.',
    ],
  ]
  return (
    <div className="demo-stage">
      <div className="demo-visual">
        {i === 0 ? (
          <img src="/examples/forma.jpg" alt="Forma Studio website" />
        ) : i === 1 ? (
          <div className="sample-note">
            <div className="type-crop" />
            <b>
              <Check /> Typography
            </b>
            <p>“Let the studio name fill the width. Keep our existing colors.”</p>
          </div>
        ) : (
          <div className="demo-brief">
            <small>DESIGN BRIEF &nbsp; / &nbsp; MASTER</small>
            <h2>Architecture homepage</h2>
            <b>Forma Studio · Typography</b>
            <p>Let the studio name fill the width. Keep our existing colors.</p>
            <b>Design check</b>
            <p>Check that the name fits on a phone without clipping.</p>
          </div>
        )}
      </div>
      <div className="demo-copy">
        <small>HOW IT WORKS &nbsp; / &nbsp; 0{i + 1} OF 03</small>
        <h1>{slides[i][0]}</h1>
        <p>{slides[i][1]}</p>
        <div className="actions">
          {i > 0 && (
            <button className="btn" onClick={() => change(i - 1)}>
              Back
            </button>
          )}
          <ActionButton onClick={() => (i === 2 ? start() : change(i + 1))}>
            {i === 2 ? 'Get started' : 'Next'}
            <ArrowRight />
          </ActionButton>
        </div>
      </div>
    </div>
  )
}

export function DirectionFlow({
  onBrief,
  gutCheck,
  library,
  save,
  editing,
  updateLibrary,
  tour,
  exit,
  connect,
  spun,
}: {
  // A profile made from checked references. It still needs a name before it is saved.
  spun?: { draft: Direction; project: string; back: () => void }
  gutCheck: () => void
  onBrief: (matches: Reference[]) => void
  editing?: Direction
  updateLibrary: (library: State) => void
  tour: boolean
  exit: () => void
  connect: () => void
} & Props) {
  const s = library.settings
  const base = editing ?? (tour && s.revision === 0 ? s.directions[0] : undefined)
  const [draft, set] = useState<Direction>(
    () =>
      spun?.draft ??
      base ?? { id: crypto.randomUUID(), name: '', picks: [], prefer: '', avoid: '' },
  )
  const [step, show] = useState<'welcome' | 'demo' | 'choose' | 'refine' | 'ready'>(
    tour ? 'welcome' : editing || spun ? 'refine' : 'choose',
  )
  const [isDefault, makeDefault] = useState(s.defaultId === draft.id)
  const [assign, setAssign] = useState(!!spun?.project)
  const [memory, editMemory] = useState(() => draft.decisions?.join('\n') ?? '')
  const decisions = memory
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const [find, search] = useState('')
  const [showStarters, setShowStarters] = useState(false)
  const [upload, setUpload] = useState(false)
  const [remove, confirm] = useState(false)
  const [task, change] = useState('Design a portfolio homepage')
  const { run, pending, error } = useAction()
  const items = optionsFor(library)
  const learned = gutSummary(gutPreferences(s.gutCheck))
  const picks = draft.picks
  // Keep an explicitly chosen starter visible even when the catalog is closed.
  const choices = items.filter(
    (r) => showStarters || !r.id.startsWith('starter-') || picks.some((p) => p.id === r.id),
  )
  const visible = choices.filter((r) =>
    [r.title, r.note, ...purposeLines(r.purpose), r.project, ...r.tags]
      .join(' ')
      .toLowerCase()
      .includes(find.trim().toLowerCase()),
  )
  function patch(data: Partial<Direction>) {
    set({ ...draft, ...data })
  }
  function toggle(id: string) {
    patch({
      picks: picks.some((p) => p.id === id)
        ? picks.filter((p) => p.id !== id)
        : [...picks, { id, focus: [] }],
    })
  }
  function submit(deleting = false) {
    run(async () => {
      if (!deleting && !approvedDecisions.safeParse(decisions).success)
        throw Error('Use up to eight distinct decisions, each no longer than 180 characters.')
      const d = { ...draft, name: draft.name.trim(), decisions }
      if (
        !deleting &&
        (!d.name || s.directions.some((other) => other.id !== d.id && same(other.name, d.name)))
      )
        throw Error('Give this direction a unique name.')
      const directions = deleting
        ? s.directions.filter((o) => o.id !== d.id)
        : base
          ? s.directions.map((o) => (o.id === d.id ? d : o))
          : [...s.directions, d]
      const settings = {
        ...s,
        directions,
        defaultId: isDefault ? d.id : s.defaultId,
        assignments: deleting
          ? s.assignments
              .filter((a) => a.directionId !== d.id || a.guidelines)
              .map((a) => (a.directionId === d.id ? { ...a, directionId: undefined } : a))
          : spun?.project && assign
            ? [
                ...s.assignments.filter((a) => a.project !== spun.project),
                {
                  ...s.assignments.find((a) => a.project === spun.project),
                  project: spun.project,
                  directionId: d.id,
                },
              ]
            : s.assignments,
      }
      const result: Settings = await api({ action: 'directions', settings })
      save(result)
      if (deleting || !tour) exit()
      else {
        set(d)
        show('ready')
      }
    })
  }
  useEffect(() => {
    window.scrollTo(0, 0)
    document.getElementById('flow-stage')?.focus({ preventScroll: true })
  }, [step])
  const isChoosing = step === 'choose'
  const final = step === 'ready'
  let brief: ReturnType<typeof makeBrief> | undefined
  let previewError
  if (final) {
    try {
      brief = makeBrief(library.references, '', task.trim(), s, draft.name)
    } catch (error) {
      previewError = error instanceof Error ? error.message : 'Check the reference selection.'
    }
  }
  useEffect(() => {
    if (task.trim() && brief) onBrief(brief.matches)
  }, [task, onBrief, brief])
  const start = () => show('choose')
  return (
    <div className={'flow ' + step}>
      <div className="flow-header">
        <Brand
          home={
            step === 'welcome' || pending
              ? undefined
              : () => {
                  if (final) {
                    set({ id: crypto.randomUUID(), name: '', prefer: '', avoid: '', picks: [] })
                    editMemory('')
                    makeDefault(false)
                  }
                  show('welcome')
                }
          }
        />
        {(isChoosing || step === 'refine') && (
          <span>
            Step {spun ? '3 of 3' : isChoosing ? '1 of 2' : '2 of 2'}{' '}
            <b>{spun ? 'Name it' : isChoosing ? 'References' : 'Preferences'}</b>
          </span>
        )}
        <button className="text-link" disabled={pending} onClick={exit}>
          {final ? 'Open library' : tour ? 'Skip to library' : 'Cancel'}
          {tour ? <ArrowUpRight /> : <X />}
        </button>
      </div>
      <div id="flow-stage" tabIndex={-1}>
        {step === 'welcome' && (
          <div className="intro">
            {new URLSearchParams(window.location.search).get('splash') === 'classic' ? (
              <Fan />
            ) : (
              <ReferenceTransform />
            )}
            <h1>
              <span>Less slop.</span> <span>More you.</span>
            </h1>
            <p>
              That folder full of screenshots? It’s finally got a job. Slopless turns your
              inspiration into creative direction for Claude, Codex, or Antigravity.
            </p>
            <div className="actions">
              <ActionButton onClick={start}>
                Get started <ArrowRight />
              </ActionButton>
              <button className="text-link" onClick={() => show('demo')}>
                <CirclePlay />
                How it works
              </button>
              <button className="text-link" onClick={gutCheck}>
                Try Gut Check
              </button>
            </div>
          </div>
        )}
        {step === 'demo' && <Walkthrough start={start} />}
        {isChoosing && (
          <div className="pick-page">
            <h1>{choices.length ? 'Pick references.' : 'Add your first reference'}</h1>
            <p>
              {choices.length
                ? 'Choose up to 12 designs. Next, tell your agent what to borrow from each.'
                : 'Upload a screenshot or start with a few words about what you like.'}
            </p>
            <div className="controls">
              {!!choices.length && (
                <div className="search">
                  <Search />
                  <input
                    type="search"
                    aria-label="Find designs"
                    placeholder="Search by name, project or tag"
                    value={find}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
              )}
              <ActionButton
                primary={!choices.length}
                disabled={picks.length >= 12}
                onClick={() => setUpload(true)}
              >
                <Plus />
                Add your own
              </ActionButton>
              {items.length > library.references.length && (
                <button
                  className="text-link"
                  aria-expanded={showStarters}
                  onClick={() => {
                    setShowStarters(!showStarters)
                    search('')
                  }}
                >
                  {showStarters ? 'Hide starter designs' : 'Show starter designs'}
                </button>
              )}
              {upload &&
                (library.projects.length ? (
                  <Modal
                    key="upload"
                    title="Add reference"
                    about={about.upload}
                    icon="add"
                    wide
                    close={() => setUpload(false)}
                  >
                    <Editor
                      onProjectCreated={(name) =>
                        updateLibrary({ ...library, projects: [...library.projects, name] })
                      }
                      draft={{ project: library.projects[0], note: '', source: '' }}
                      library={library}
                      close={() => setUpload(false)}
                      done={(refs, result) => {
                        updateLibrary({ ...library, references: [...refs, ...library.references] })
                        patch({
                          picks: [...picks, ...refs.map(({ id }) => ({ id, focus: [] }))].slice(
                            0,
                            12,
                          ),
                        })
                        if (result === 'partial') return
                        search('')
                        setUpload(false)
                        window.scrollTo(0, 0)
                      }}
                    />
                  </Modal>
                ) : (
                  <Modal
                    key="project"
                    title="Create a project for your uploads"
                    about={about.project}
                    icon="folder"
                    close={() => setUpload(false)}
                  >
                    <NewProject
                      done={(project) => updateLibrary({ ...library, projects: [project] })}
                    />
                  </Modal>
                ))}
            </div>
            <div className="pick-grid">
              {visible.map((r) => {
                const position = picks.findIndex((p) => p.id === r.id)
                return (
                  <button
                    key={r.id}
                    aria-label={'Select ' + r.title}
                    aria-pressed={position >= 0}
                    disabled={position < 0 && picks.length >= 12}
                    onClick={() => toggle(r.id)}
                  >
                    <div className="thumb">
                      <Artwork item={r} />
                      <i>{position >= 0 ? <Check /> : <Plus />}</i>
                    </div>
                    <div>
                      <b>{r.title}</b>
                      <span>{r.example ? 'Example' : r.project}</span>
                    </div>
                  </button>
                )
              })}
            </div>
            {!!choices.length && !visible.length && (
              <p>No designs found. Try another name or tag.</p>
            )}
          </div>
        )}
        {isChoosing && (
          <GlassSurface className="pick-bar" depth={34}>
            <div className="selection-count" aria-live="polite">
              <span>{picks.length} selected</span>
              {picks.length === 0 && <small>Images are optional</small>}
            </div>
            {picks.length > 0 && (
              <div className="selected-previews" aria-label="Selected references" role="group">
                {picks.slice(-3).map((p) => {
                  const item = items.find((r) => r.id === p.id)
                  return (
                    item && (
                      <button
                        key={item.id}
                        aria-label={'Deselect ' + item.title}
                        title={'Deselect ' + item.title}
                        onClick={() => toggle(item.id)}
                      >
                        <Artwork item={item} />
                        <X />
                      </button>
                    )
                  )
                })}
              </div>
            )}
            <ActionButton onClick={() => show('refine')}>
              {picks.length ? 'Continue' : 'Start with words'}
              <ArrowRight />
            </ActionButton>
          </GlassSurface>
        )}
        {step === 'refine' && (
          <div className="refine-page">
            <h1>{spun ? 'Your profile.' : 'What should your agent borrow?'}</h1>
            <p>
              {spun
                ? 'Drop anything that’s off and add your own words if you like. It saves as a direction, so your briefs can use it right away.'
                : 'These images stay available in every project with this direction. A project with its own references uses those first, and you can add any of these to a brief.'}
            </p>
            <div className="refine-body">
              <div className="picks">
                {!!draft.learned?.length && (
                  <section className="learned-lines">
                    <div className="line">
                      <h3>Taken from your references · {draft.learned.length}</h3>
                      {spun && (
                        <button className="text-link" onClick={spun.back}>
                          Change what’s checked
                          <ArrowRight />
                        </button>
                      )}
                    </div>
                    <LearnedLines
                      lines={draft.learned}
                      references={items}
                      remove={(line) => (
                        <button
                          type="button"
                          className="icon"
                          aria-label={'Remove ' + line.text}
                          onClick={() =>
                            patch({ learned: draft.learned?.filter((l) => l !== line) })
                          }
                        >
                          <X />
                        </button>
                      )}
                    />
                  </section>
                )}
                <div className="line">
                  <h3>References · {picks.length}</h3>
                  <button className="text-link" onClick={spun ? spun.back : start}>
                    {picks.length ? 'Change selection' : 'Choose references'}
                    <ArrowRight />
                  </button>
                </div>
                {picks.map((p) => {
                  const item = items.find((r) => r.id === p.id)
                  if (!item) return null
                  return (
                    <article key={p.id}>
                      <div className="thumb">
                        <Artwork item={item} />
                      </div>
                      <div>
                        <div className="line">
                          <h3>{item.title}</h3>
                          <button
                            className="icon"
                            aria-label={'Remove ' + item.title}
                            onClick={() => toggle(p.id)}
                          >
                            <X />
                          </button>
                        </div>
                        <div
                          className="aspects"
                          role="group"
                          aria-label={'What to borrow from ' + item.title}
                        >
                          {aspects.map((a) => (
                            <button
                              key={a}
                              aria-pressed={p.focus.includes(a)}
                              onClick={() =>
                                patch({
                                  picks: picks.map((x) =>
                                    x === p
                                      ? {
                                          ...p,
                                          focus: p.focus.includes(a)
                                            ? p.focus.filter((f) => f !== a)
                                            : [...p.focus, a],
                                        }
                                      : x,
                                  ),
                                })
                              }
                            >
                              {p.focus.includes(a) && <Check />}
                              {a}
                            </button>
                          ))}
                        </div>
                      </div>
                    </article>
                  )
                })}
                {!picks.length && (
                  <p className="helper">
                    You can start with written preferences and add images from your library later.
                  </p>
                )}
              </div>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  submit()
                }}
              >
                <label>
                  {spun ? 'Profile name' : 'Direction name'}
                  <input
                    required
                    maxLength={60}
                    placeholder="e.g. Editorial"
                    value={draft.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <label>
                  <span className="field-title">
                    What do you like?
                    <small aria-hidden="true">{draft.prefer.length} / 800</small>
                  </span>
                  <textarea
                    rows={5}
                    maxLength={800}
                    value={draft.prefer}
                    onChange={(e) => patch({ prefer: e.target.value })}
                    placeholder="Big headlines, generous margins and one strong image."
                  />
                </label>
                <label>
                  <span className="field-title">
                    What should your agent avoid?
                    <small aria-hidden="true">{draft.avoid.length} / 500</small>
                  </span>
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={draft.avoid}
                    onChange={(e) => patch({ avoid: e.target.value })}
                    placeholder="Decorative gradients and rows of identical cards."
                  />
                </label>
                <details className="extra-fields">
                  <summary>Design memory{decisions.length ? ' · ' + decisions.length : ''}</summary>
                  <div className="stack">
                    <label>
                      Approved decisions
                      <textarea
                        rows={3}
                        value={memory}
                        onChange={(e) => editMemory(e.target.value)}
                        placeholder="Keep product photos uncropped."
                        aria-describedby="memory-help"
                      />
                    </label>
                    <p className="helper" id="memory-help">
                      Save up to eight decisions, one per line. Each applies to every brief using
                      this direction. Delete a line and save to forget it.
                    </p>
                  </div>
                </details>
                {s.defaultId === draft.id ? (
                  <>
                    {learned && (
                      <p className="helper">
                        <strong>Learned from Gut Check</strong> · {learned} Updates as you rate.
                      </p>
                    )}
                    <p className="helper">
                      This is your default direction. Use it by asking your agent to design with
                      Slopless.
                    </p>
                  </>
                ) : (
                  <label className="opt">
                    <input
                      type="checkbox"
                      checked={isDefault}
                      onChange={(e) => makeDefault(e.target.checked)}
                    />
                    Make this my default direction
                  </label>
                )}
                {spun?.project && (
                  <label className="opt">
                    <input
                      type="checkbox"
                      checked={assign}
                      onChange={(e) => setAssign(e.target.checked)}
                    />
                    Use it for {spun.project}
                  </label>
                )}
                {error && <p role="alert">{error}</p>}
                <ActionButton specular={tour} disabled={pending || !draft.name.trim()}>
                  {pending
                    ? 'Saving…'
                    : tour
                      ? 'Save and preview brief'
                      : spun
                        ? 'Save profile'
                        : 'Save direction'}
                  <ArrowRight />
                </ActionButton>
                {editing &&
                  s.defaultId !== draft.id &&
                  !isDefault &&
                  (remove ? (
                    <>
                      <p>
                        Delete this direction? Assigned projects will follow the default. Your
                        references stay in the library.
                      </p>
                      <div className="actions">
                        <button className="btn" type="button" onClick={() => confirm(false)}>
                          Cancel
                        </button>
                        <button
                          className="btn primary danger-bg"
                          type="button"
                          disabled={pending}
                          onClick={() => submit(true)}
                        >
                          Delete direction
                        </button>
                      </div>
                    </>
                  ) : (
                    <button type="button" className="text-link" onClick={() => confirm(true)}>
                      <Trash2 />
                      Delete direction
                    </button>
                  ))}
              </form>
            </div>
          </div>
        )}
        {final && (
          <div className="ready-page">
            <div className="stack">
              <small>
                <Check /> DIRECTION SAVED
              </small>
              <h1>{draft.name} is ready.</h1>
              <p>
                Try a task to see what your agent gets. Copy the text and attach your files, or
                connect Codex.
              </p>
              <label>
                Try a design task
                <input value={task} maxLength={1500} onChange={(e) => change(e.target.value)} />
              </label>
              <div className="actions">
                <ActionButton specular type="button" onClick={connect}>
                  <Unplug />
                  Connect Codex
                </ActionButton>
                {task.trim() && brief && (
                  <>
                    <BriefDelivery primary={false} brief={brief.portable}>
                      <BriefCopyButton kind="agent" value={brief.prompt(mcpLibrary)} />
                    </BriefDelivery>
                  </>
                )}
              </div>
              <div className="try-prompt">
                <b>Once connected, say</b>
                <p>
                  “Use {mcpLibrary === 'hosted' ? 'hosted Slopless' : 'local Slopless'} with the{' '}
                  {draft.name} direction. {task.trim() || 'Design a portfolio homepage'}.”
                </p>
              </div>
              <button className="text-link" onClick={exit}>
                Go to library <ArrowRight />
              </button>
            </div>
            <div className="live-brief" aria-live="polite">
              <small>BRIEF PREVIEW &nbsp; / &nbsp; {draft.name}</small>
              {previewError ? (
                <p role="alert">{previewError}</p>
              ) : task.trim() && brief ? (
                <>
                  <h2>{task}</h2>
                  {draft.prefer && <p>{draft.prefer}</p>}
                  {draft.avoid && <p>Avoid — {draft.avoid}</p>}
                  {draft.decisions?.map((decision) => (
                    <p key={decision}>Approved — {decision}</p>
                  ))}
                  {!!draft.learned?.length && (
                    <LearnedLines lines={draft.learned} references={items} />
                  )}
                  {brief.gut && <p>Gut Check · {gutSummary(brief.gut)}</p>}
                  {brief.matches.map((r) => (
                    <div className="match-row" key={r.id}>
                      <Artwork item={r} />
                      <div>
                        <b>{r.title}</b>
                        <p>{r.reason}</p>
                        {r.note && <p>{r.note}</p>}
                        {purposeLines(r.purpose).map((line) => (
                          <p key={line}>{line}</p>
                        ))}
                      </div>
                    </div>
                  ))}
                  <h3>Design checks</h3>
                  {brief.checks.map((c) => (
                    <p key={c.name}>{c.advice}</p>
                  ))}
                  <details>
                    <summary>Read full brief</summary>
                    <pre>{brief.portable.text}</pre>
                  </details>
                </>
              ) : (
                <p>Enter a task to see your brief.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
