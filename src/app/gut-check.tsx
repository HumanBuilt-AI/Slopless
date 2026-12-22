import { track } from './analytics'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Undo2, Maximize2 } from 'lucide-react'
import { ActionButton, Modal, useAction } from './shared'
import { api, cloud } from './client'
import type { Settings } from '@/lib/directions'
import { designIds as ids, gutDraftKey, gutPreferences, type GutResult } from '@/lib/gut-check'
import { deck, gutImage } from '@/lib/gut-deck'
import {
  start,
  readDraft,
  savedRound,
  resultOf,
  undoVote,
  advance,
  singles,
  reactions,
} from '@/lib/gut-round'
import './gut-check.css'

const labels = ['👎 Not for me', '😐 Neutral', '❤️ Love it']
const tasks = ['Portfolio', 'Print plans', 'Notifications']
const questions = {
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
function restore(key: string, saved?: GutResult) {
  try {
    const draft = readDraft(JSON.parse(localStorage.getItem(key) ?? 'null'))
    if (draft) return draft
  } catch {}
  return saved ? savedRound(saved) : start()
}
const pose = (x: number, y: number) =>
  'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + Math.max(-16, Math.min(16, x / 28)) + 'deg)'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
type Drag = { id: number; x: number; y: number; limit: number; samples: number[][] }
export function GutCheck({
  user,
  preview,
  settings,
  save,
  close,
}: {
  preview?: boolean
  user: string
  settings: Settings
  save: (next: Settings) => void
  close: () => void
}) {
  const saved = settings.gutCheck
  const { run, pending, error, clearError } = useAction()
  const key = gutDraftKey(user)
  const [round, set] = useState(() => restore(key, saved)),
    [inspect, zoom] = useState(0),
    [restart, ask] = useState<false | 'replace' | 'clear'>(false),
    [temporary, warn] = useState(false)
  const { votes, order } = round,
    n = votes.length,
    id = order[n],
    next = order[n + 1]
  const legacy = round.version === 1
  const total = legacy ? ids.length : reactions
  const other = !legacy && id && n >= singles ? deck[id - 1].partner : undefined
  const image = (id: number) => (legacy ? '/gut-check/' + id + '.webp' : gutImage(id))
  const task = (id: number) => (legacy ? tasks[(id - 1) % 3] : deck[id - 1].task)
  const result = resultOf(round)
  const matchesSaved =
    !!result &&
    !!saved &&
    result.version === saved.version &&
    JSON.stringify(savedRound(result)) === JSON.stringify(savedRound(saved))
  const prefs = result ? gutPreferences(result) : null
  function persist(value: GutResult | null) {
    run(async () => {
      const next: Settings = await api({
        action: 'gut-check',
        revision: settings.revision,
        result: value,
      })
      save(next)
      if (value && !matchesSaved) track('gut_check_saved')
      if (!value) set(start())
      ask(false)
    })
  }
  const front = useRef<HTMLDivElement>(null),
    back = useRef<HTMLImageElement>(null),
    stamp = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null),
    busy = useRef(false)
  useEffect(() => {
    try {
      if (matchesSaved) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(round))
    } catch {
      warn(true)
    }
  }, [key, round, matchesSaved])
  function undo() {
    if (!pending && !busy.current && !drag.current && n) {
      clearError()
      ask(false)
      set(undoVote(round))
    }
  }
  async function vote(k: number, speed = 0) {
    const el = front.current,
      under = back.current
    if (busy.current || drag.current || inspect || !id) return
    if (other) {
      set(advance(round, k))
      return
    }
    if (!el) return
    busy.current = true
    if (!reduced()) {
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
    }
    busy.current = false
    if (el.isConnected) {
      set(advance(round, k))
      if (n === 0) track('gut_check_started')
      if (n + 1 === total) track('gut_check_completed')
    }
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (!id || inspect || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const k = ['ArrowLeft', 'ArrowUp', 'ArrowRight'].indexOf(e.key)
      if (k >= 0) {
        e.preventDefault()
        void vote(other ? 2 - k : k)
      }
      if (e.key === 'z') undo()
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
  function download() {
    const data = order.map((design, i) => ({
      design,
      task: task(design),
      ...(!legacy ? { version: 2 } : {}),
      ...(i >= singles
        ? { other: deck[design - 1].partner, reaction: ['B', 'No preference', 'A'][votes[i]] }
        : { reaction: labels[votes[i]] }),
    }))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    )
    a.download = 'Gut-Check.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <div className="gut">
      <div className="gut-top">
        <span aria-live="polite">
          {id
            ? n + 1 + ' / ' + total + ' · ' + task(id)
            : legacy
              ? 'Your reactions · Original round'
              : 'Your reactions'}
        </span>
        <button className="text-link" disabled={!n || pending} onClick={undo}>
          <Undo2 /> Undo
        </button>
      </div>
      {inspect > 0 && (
        <Modal wide title={task(inspect)} close={() => zoom(0)}>
          <div className="gut-zoom">
            <img src={image(inspect)} alt={task(inspect) + ' full size'} />
          </div>
        </Modal>
      )}
      {other ? (
        <>
          <h3 aria-live="polite">{questions[deck[id - 1].axis]}</h3>
          <div className="gut-pair">
            {[id, other].map((design, i) => {
              const option = i ? 'B' : 'A'
              return (
                <div key={option}>
                  <button
                    className="gut-option"
                    onClick={() => vote(i ? 0 : 2)}
                    aria-label={'Choose ' + option}
                  >
                    <img
                      key={design}
                      src={image(design)}
                      alt={task(design) + ' option ' + option}
                    />
                    <span>
                      {i ? '→' : '←'} Choose {option}
                    </span>
                  </button>
                  <button className="text-link" onClick={() => zoom(design)}>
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
      ) : !result ? (
        <>
          <div className="gut-stage" key={id}>
            {next && (
              <img className="gut-next" ref={back} src={image(next)} alt="" draggable={false} />
            )}
            <div
              ref={front}
              className="gut-card"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={move}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
            >
              <img src={image(id)} draggable={false} alt={task(id) + ' example ' + id} />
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
            <span>Swipe or use arrow keys</span>
            <button className="text-link" onClick={() => zoom(id)}>
              <Maximize2 /> Inspect
            </button>
          </div>
        </>
      ) : (
        <div className="gut-results">
          {labels.map((l, i) => (
            <div className="gut-top" key={l}>
              {l}
              <strong>{votes.slice(0, singles).filter((v) => v === i).length}</strong>
            </div>
          ))}
          {!legacy && (
            <div className="gut-top">
              Comparisons<strong>{reactions - singles}</strong>
            </div>
          )}
          <section className="gut-summary" aria-label="Brief preferences">
            <h3>{prefs ? 'Suggested preferences' : 'No clear pattern yet'}</h3>
            {prefs ? (
              <>
                {prefs.favor.length > 0 && (
                  <p>
                    <strong>Favor</strong> {prefs.favor.join(' · ')}
                  </p>
                )}
                {prefs.avoid.length > 0 && (
                  <p>
                    <strong>Use less of</strong> {prefs.avoid.join(' · ')}
                  </p>
                )}
                {prefs.usability && (
                  <p>
                    <strong>Usability priorities</strong> {prefs.usability.join(' · ')}
                  </p>
                )}
                <p>
                  These suggestions guide open choices. Your instructions and references come first.
                </p>
              </>
            ) : (
              <p>
                Your choices didn’t show a strong preference. This round won’t add guidance to
                briefs.
              </p>
            )}
          </section>
          {restart ? (
            <>
              <p>
                {restart === 'clear'
                  ? 'Remove your saved reactions and stop using them in briefs?'
                  : saved
                    ? preview
                      ? 'Start a preview round? Your live settings stay unchanged.'
                      : 'Start over? Your saved round stays in place until you save a new one.'
                    : 'Replace this round and its reactions?'}
              </p>
              <button className="btn" disabled={pending} onClick={() => ask(false)}>
                Cancel
              </button>
              <button
                className="btn"
                disabled={pending}
                onClick={() => {
                  if (restart === 'clear') return persist(null)
                  ask(false)
                  clearError()
                  set(start())
                }}
              >
                {restart === 'clear' ? 'Remove saved round' : 'Replace round'}
              </button>
            </>
          ) : (
            <>
              {preview ? (
                <p>
                  This preview keeps your round in this browser. You can download it below. Your
                  live settings stay unchanged.
                </p>
              ) : (
                <div className="gut-actions">
                  {!matchesSaved && (
                    <ActionButton
                      type="button"
                      specular={!!prefs}
                      disabled={pending}
                      onClick={() => persist({ ...result, enabled: !!prefs })}
                    >
                      {pending ? 'Saving…' : prefs ? 'Save and use in briefs' : 'Save round'}
                    </ActionButton>
                  )}
                  {matchesSaved && prefs && (
                    <button
                      className="btn"
                      disabled={pending}
                      onClick={() => persist({ ...result, enabled: !saved.enabled })}
                    >
                      {saved.enabled ? 'Pause in briefs' : 'Use in briefs'}
                    </button>
                  )}
                  {matchesSaved && (
                    <button className="btn primary" disabled={pending} onClick={close}>
                      Done
                    </button>
                  )}
                </div>
              )}
              <div className="gut-actions">
                <button className="text-link" onClick={download}>
                  Download JSON
                </button>
                <button className="text-link" disabled={pending} onClick={() => ask('replace')}>
                  {legacy ? 'New round · 30 reactions' : 'New round'}
                </button>
                {!preview && matchesSaved && (
                  <button className="text-link" disabled={pending} onClick={() => ask('clear')}>
                    Remove round
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {saved && !matchesSaved && (
        <button
          className="text-link"
          disabled={pending}
          onClick={() => {
            clearError()
            ask(false)
            set(savedRound(saved))
          }}
        >
          Return to saved round
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <p role="status">
        {matchesSaved
          ? saved.enabled
            ? 'Saved. Gut Check is active in automatic briefs.'
            : 'Saved. Gut Check is off for briefs.'
          : preview && result
            ? null
            : result
              ? (cloud
                  ? 'Your account saves these reactions with Directions. Connected apps with access to Directions can read them.'
                  : 'Saving stores your reactions in this local library.') +
                (saved ? ' This replaces your previous round.' : '') +
                ' Only the summary appears in briefs.'
              : preview
                ? 'This preview stays in your browser.'
                : 'This round stays in this browser until you save it.'}
        {temporary &&
          !matchesSaved &&
          ' Browser storage unavailable. Keep this window open to finish.'}
      </p>
    </div>
  )
}
