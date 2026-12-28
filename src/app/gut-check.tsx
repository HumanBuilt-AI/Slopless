import { track } from './analytics'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Undo2, Maximize2 } from 'lucide-react'
import { ActionButton, Modal, useAction } from './shared'
import { api } from './client'
import { saveChanges, setSession, unsavedChanges, useGutEntry } from './gut-store'
import { Lemon, moodOf, type Mood } from './lemon'
import type { Settings } from '@/lib/directions'
import {
  addExamples,
  addGutChanges,
  exampleAxis,
  examplesOf,
  gutDraftKey,
  gutPreferences,
  type GutRunning,
} from '@/lib/gut-check'
import { GutLines, shown, type Shown } from './evidence'
import { cardAxis, isBoth, react, recentExamples, startSession, undo } from '@/lib/gut-session'
import { photoCredit, photoSource, photoSrc, type Photo } from '@/lib/gut-photos'
import { pairKey, type Axis, type Side } from '@/lib/gut-pairs'
import './gut-check.css'

const labels = ['👎 Not for me', '😐 Neutral', '❤️ Love it']
const questions: Record<Axis, string> = {
  type: 'Which headline font do you prefer?',
  density: 'How much detail feels right?',
  color: 'Which palette do you prefer?',
  tone: 'Which theme do you prefer?',
  shape: 'Which corner style do you prefer?',
  backdrop: 'Which background do you prefer?',
  scale: 'Which heading size works better?',
  labels: 'Which buttons are easier to understand?',
  typography: 'Which type is easier to read?',
  priority: 'Which makes the next step clearer?',
}
const firstLines = [
  'Harsh. I like it.',
  'The fence is comfy, isn’t it?',
  'Look at you, having feelings.',
]
const milestones: Record<number, string> = {
  25: '25 already? Long wait.',
  50: '50. You’re procrastinating.',
  100: '100. I’m impressed. Slightly.',
}
const pose = (x: number, y: number) =>
  'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + Math.max(-16, Math.min(16, x / 28)) + 'deg)'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const noVotes = { count: 0, scores: {} }
function verdict(result: GutRunning) {
  if (!result.count) return 'Nothing to judge yet.'
  const { length } = traits(result)
  if (!length) return 'Still can’t read you.'
  return length < 3 ? 'I’m starting to get you.' : 'So you do have taste. I had my doubts.'
}
const traits = (result: GutRunning) => {
  const prefs = gutPreferences({ ...result, enabled: true })
  return prefs ? [...prefs.favor, ...(prefs.usability ?? [])] : []
}
// Real images load after the page, so reserve their shape.
const frame = ({ photo }: Shown) =>
  photo && ({ '--ratio': photo.width / photo.height } as CSSProperties)
const frameClass = (name: string, { photo }: Shown) => name + (photo ? ' gut-photo' : '')
function Credit({ photo, full }: { photo: Photo; full?: boolean }) {
  const { name, url } = photoSource(photo)
  return (
    <a className="gut-credit" href={url} target="_blank" rel="noopener noreferrer">
      {photoCredit(photo) + (full ? ', from ' + name : '')}
    </a>
  )
}
type Drag = { id: number; x: number; y: number; limit: number; samples: number[][] }
export function GutCheck({
  user,
  preview,
  settings,
  save,
}: {
  preview?: boolean
  user: string
  settings: Settings
  save: (next: Settings) => void
}) {
  const { run, pending, error, clearError } = useAction()
  const key = gutDraftKey(user)
  const entry = useGutEntry(key)
  const { session } = entry
  const [card, next] = session.queue
  const { side } = card
  const both = isBoth(card)
  const design = shown(card)
  const unsent = unsavedChanges(entry)
  const total = addGutChanges(settings.gutCheck, unsent)
  const saved = addExamples(settings.gutEvidence, unsent.examples)
  // Traits learned before designs were remembered fall back to this browser's last ratings.
  const examples = [
    ...saved,
    ...addExamples(recentExamples(session)).filter(
      (e) => !saved.some((s) => exampleAxis(s) === exampleAxis(e) && s.side === e.side),
    ),
  ]
  const direction = settings.directions.find((d) => d.id === settings.defaultId)!.name
  const prefs = gutPreferences({ ...total, enabled: true })
  const [picks, showPicks] = useState(false),
    [inspect, zoom] = useState<Shown | null>(null),
    [confirming, confirm] = useState(false),
    [unsaved, setUnsaved] = useState(false)
  const [mood, feel] = useState<{ mood: Mood; beat: number }>({ mood: 'rest', beat: 0 }),
    [say, speak] = useState('First reaction only. Don’t overthink it.'),
    [dialog, setDialog] = useState<Element | null>(null)
  const visit = useRef({ votes: 0, saved: false, used: new Set<number>() })
  const front = useRef<HTMLDivElement>(null),
    back = useRef<HTMLImageElement>(null),
    stamp = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null),
    busy = useRef(false)

  async function sync() {
    if (preview) return
    try {
      await saveChanges(key, save)
      setUnsaved(false)
      if (!visit.current.saved && visit.current.votes) {
        visit.current.saved = true
        track('gut_check_saved')
      }
    } catch {
      setUnsaved(true)
    }
  }
  const leave = useEffectEvent(() => void sync())
  useEffect(() => () => leave(), [])
  useEffect(() => {
    if (mood.mood === 'rest') return
    const timer = setTimeout(() => feel((m) => ({ ...m, mood: 'rest' })), 1500)
    return () => clearTimeout(timer)
  }, [mood])
  useEffect(() => {
    // Fetch real images a card or two early, so they are there when their turn comes.
    for (const c of session.queue) if ('photo' in c) new Image().src = photoSrc(c.photo)
  }, [session.queue])
  function look(x: number, y: number) {
    const el = dialog?.querySelector<HTMLElement>('.lemon')
    el?.style.setProperty('--look-x', String(Math.max(-1, Math.min(1, x))))
    el?.style.setProperty('--look-y', String(Math.max(-1, Math.min(1, y))))
  }
  function record(k: number) {
    const after = react(session, k)
    const { current } = visit
    const learned = traits(
      addGutChanges(settings.gutCheck, unsavedChanges({ ...entry, session: after })),
    ).find((trait) => !traits(total).includes(trait))
    setSession(key, after)
    current.votes++
    const isNew = !both && !current.used.has(k)
    if (!both) current.used.add(k)
    speak(
      learned
        ? learned + '? Noted.' + (total.enabled && !preview ? ' Added to ' + direction + '.' : '')
        : (milestones[current.votes] ?? (isNew ? firstLines[k] : '')),
    )
    if (current.votes === 1) track('gut_check_started')
    if (after.unsaved.count >= 5) void sync()
  }
  function goBack() {
    if (pending || busy.current || drag.current || !session.history.length) return
    clearError()
    setSession(key, undo(session))
    speak('Second thoughts? Allowed.')
  }
  async function vote(k: number, speed = 0) {
    const el = front.current,
      under = back.current
    if (busy.current || drag.current || inspect || picks) return
    feel((m) => ({ mood: both && k !== 1 ? 'love' : moodOf(k), beat: m.beat + 1 }))
    if (both) return record(k)
    if (!el) return
    busy.current = true
    if (!reduced()) {
      look(k - 1, k === 1 ? -1 : 0)
      const duration = Math.max(165, 285 - speed * 55)
      const end = k === 1 ? pose(0, -innerHeight) : pose((k ? 1 : -1) * innerWidth, 0)
      const leave = el.animate(
        [{ transform: getComputedStyle(el).transform }, { transform: end }],
        {
          duration,
          easing: speed > 0.6 ? 'cubic-bezier(.22,.23,.58,1)' : 'cubic-bezier(.34,.08,.54,1)',
          fill: 'forwards',
        },
      )
      if (under)
        under.animate(
          [
            {
              transform: getComputedStyle(under).transform,
              opacity: getComputedStyle(under).opacity,
            },
            { transform: 'none', opacity: 1 },
          ],
          { duration, easing: 'cubic-bezier(.2,.78,.3,1)', fill: 'forwards' },
        )
      await leave.finished.catch(() => {})
      look(0, 0)
    }
    busy.current = false
    if (el.isConnected) record(k)
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (inspect || picks || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const k = ['ArrowLeft', 'ArrowUp', 'ArrowRight'].indexOf(e.key)
      if (k >= 0) {
        e.preventDefault()
        void vote(both ? 2 - k : k)
      }
      if (e.key === 'z') goBack()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy.current || !e.isPrimary || e.button) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    for (const node of [el, back.current]) node?.getAnimations().forEach((a) => a.cancel())
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      limit: Math.min(100, el.offsetWidth * 0.25),
      samples: [[0, 0, e.timeStamp]],
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const x = e.clientX - d.x,
      y = e.clientY - d.y
    d.samples.push([x, y, e.timeStamp])
    while (d.samples.length > 1 && e.timeStamp - d.samples[0][2] > 85) d.samples.shift()
    const [sx, sy, time] = d.samples[0],
      ms = Math.max(16, e.timeStamp - time)
    const up = -y > Math.abs(x),
      distance = up ? -y : Math.abs(x),
      speed = up ? (sy - y) / ms : ((x - sx) * Math.sign(x)) / ms
    const dir = up ? 1 : y > Math.abs(x) ? -1 : x < 0 ? 0 : 2
    const t = dir < 0 ? 0 : Math.min(1, distance / d.limit)
    const commit = dir >= 0 && (t === 1 || (distance >= 24 && speed > 0.62))
    if (stamp.current) {
      stamp.current.textContent = labels[dir]?.split(' ')[0] ?? ''
      stamp.current.style.opacity = String(commit ? 1 : t * 0.78)
    }
    look(x / d.limit, y / d.limit)
    if (!reduced()) {
      e.currentTarget.style.transform = pose(x, y)
      const under = back.current
      if (under) {
        under.style.opacity = String(Math.min(1, t * 2))
        under.style.transform =
          'translateY(' + 12 * (1 - t) + 'px) scale(' + (0.94 + 0.06 * t) + ')'
      }
    }
    if (e.type === 'pointerup') {
      if (commit) {
        drag.current = null
        void vote(dir, Math.max(0, speed))
      } else cancel(e)
    }
  }
  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    look(0, 0)
    if (stamp.current) stamp.current.textContent = ''
    for (const el of [front.current, back.current]) {
      if (!el) continue
      const from = { transform: el.style.transform, opacity: el.style.opacity || '1' }
      el.style.transform = ''
      el.style.opacity = ''
      if (!reduced() && from.transform)
        el.animate(
          [
            from,
            { transform: getComputedStyle(el).transform, opacity: getComputedStyle(el).opacity },
          ],
          { duration: 320, easing: 'cubic-bezier(.2,.9,.26,1.14)' },
        )
    }
  }
  function update(result: GutRunning | null) {
    run(async () => {
      // Send finished votes first, so the change applies to everything rated so far.
      let current = settings
      await saveChanges(key, (next) => save((current = next)))
      save(
        await api({
          action: 'gut-check',
          revision: current.revision,
          result: result && {
            ...addGutChanges(current.gutCheck, noVotes),
            enabled: result.enabled,
          },
        }),
      )
      if (!result) {
        setSession(key, startSession())
        showPicks(false)
        speak('Clean slate. Impress me.')
      }
      confirm(false)
    })
  }
  const { name } = design
  const other: Side = side ? 0 : 1
  const cardId = ('pair' in card ? pairKey(card.pair) : card.photo + card.match) + side
  const under = next && !isBoth(next) ? shown(next) : null
  return (
    <div className="gut" ref={(node) => setDialog(node?.closest('dialog') ?? null)}>
      {dialog && createPortal(<Lemon {...mood} say={picks ? verdict(total) : say} />, dialog)}
      <div className="gut-top">
        <span aria-live="polite">
          {picks ? 'Your picks so far' : total.count + ' rated · ' + name}
        </span>
        <div className="gut-links">
          {!picks && (
            <button
              className="text-link"
              disabled={!session.history.length || pending}
              onClick={goBack}
            >
              <Undo2 /> Undo
            </button>
          )}
          <button
            className="text-link"
            onClick={() => {
              if (busy.current) return
              if (!picks) void sync()
              confirm(false)
              clearError()
              showPicks(!picks)
            }}
          >
            {picks ? 'Back to rating' : 'Your picks'}
          </button>
        </div>
      </div>
      {inspect && (
        <Modal wide title={inspect.name} close={() => zoom(null)}>
          <div className="gut-zoom">
            <img src={inspect.src} alt={inspect.name + ' full size'} />
          </div>
          {inspect.photo && <Credit photo={inspect.photo} full />}
        </Modal>
      )}
      {picks ? (
        <div className="gut-results">
          <section className="gut-summary" aria-label="Your picks">
            <h3>{prefs ? 'What you lean toward' : 'No clear pattern yet'}</h3>
            {prefs ? (
              <>
                {prefs.favor.length > 0 && (
                  <>
                    <strong>Favor</strong>
                    <GutLines traits={prefs.favor} examples={examples} open={zoom} />
                  </>
                )}
                {[...prefs.favor, ...(prefs.usability ?? [])].some(
                  (trait) => !examplesOf(trait, examples).length,
                ) && <p>Where no designs show, they’ll appear as you rate more.</p>}
                {prefs.avoid.length > 0 && (
                  <p>
                    <strong>Use less of</strong> {prefs.avoid.join(' · ')}
                  </p>
                )}
                {prefs.usability && (
                  <>
                    <strong>Usability priorities</strong>
                    <GutLines traits={prefs.usability} examples={examples} open={zoom} />
                  </>
                )}
              </>
            ) : (
              <p>Rate a few more designs and your preferences will show up here.</p>
            )}
            <p>
              {preview
                ? 'This preview stays in your browser. Your live settings stay unchanged.'
                : !total.enabled
                  ? 'Paused. ' + direction + ' ignores Gut Check until you turn it back on.'
                  : (prefs ? 'Added to ' : 'Anything it learns goes to ') +
                    direction +
                    ', your default direction, and updates as you rate. Your own notes and references come first.'}
            </p>
          </section>
          {confirming ? (
            <>
              <p>Clear everything Gut Check has learned and start over?</p>
              <div className="gut-actions">
                <button className="btn" disabled={pending} onClick={() => confirm(false)}>
                  Cancel
                </button>
                <button className="btn" disabled={pending} onClick={() => update(null)}>
                  Clear my picks
                </button>
              </div>
            </>
          ) : (
            <div className="gut-actions">
              <ActionButton type="button" onClick={() => showPicks(false)}>
                Keep rating
              </ActionButton>
              {!preview && total.count > 0 && (
                <>
                  <button
                    className="btn"
                    disabled={pending}
                    onClick={() => update({ ...total, enabled: !total.enabled })}
                  >
                    {total.enabled ? 'Pause in ' + direction : 'Use in ' + direction}
                  </button>
                  <button className="text-link" disabled={pending} onClick={() => confirm(true)}>
                    Start over
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      ) : both ? (
        <>
          <h3 aria-live="polite">{questions[cardAxis(card)]}</h3>
          <div className="gut-pair">
            {[design, shown(card, other)].map((version, i) => {
              const option = i ? 'B' : 'A'
              return (
                <div key={option}>
                  <button
                    className="gut-option"
                    onClick={() => vote(i ? 0 : 2)}
                    aria-label={'Choose ' + option}
                  >
                    <img src={version.src} alt={name + ' option ' + option} />
                    <span>
                      {i ? '→' : '←'} Choose {option}
                    </span>
                  </button>
                  <button className="text-link" onClick={() => zoom(version)}>
                    <Maximize2 /> Inspect {option}
                  </button>
                </div>
              )
            })}
          </div>
          <button className="btn gut-tie" onClick={() => vote(1)}>
            ↑ No preference
          </button>
        </>
      ) : (
        <>
          <div className="gut-stage" key={cardId}>
            {under && (
              <img
                className={frameClass('gut-next', under)}
                style={frame(under)}
                ref={back}
                src={under.src}
                alt=""
                draggable={false}
              />
            )}
            <div
              ref={front}
              className={frameClass('gut-card', design)}
              style={frame(design)}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={move}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
            >
              <img src={design.src} draggable={false} alt={name + ' example'} />
              <span ref={stamp} aria-hidden="true" />
            </div>
          </div>
          <div className="gut-buttons">
            {labels.map((l, i) => (
              <button key={l} onClick={() => vote(i)}>
                <span>{l.split(' ')[0]}</span>
                {['←', '↑', '→'][i]} {l.slice(l.indexOf(' ') + 1)}
              </button>
            ))}
          </div>
          <div className="gut-top">
            {design.photo ? <Credit photo={design.photo} /> : <span>Swipe or use arrow keys</span>}
            <button className="text-link" onClick={() => zoom(design)}>
              <Maximize2 /> Inspect
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <p role="status">
        {unsaved
          ? 'Couldn’t save just now. Your ratings are kept here and will be sent with your next ones.'
          : preview
            ? 'This preview stays in your browser.'
            : 'Stop whenever you like. Your ratings save as you go.'}
        {!entry.stored && ' Browser storage is unavailable, so keep this window open.'}
      </p>
    </div>
  )
}
