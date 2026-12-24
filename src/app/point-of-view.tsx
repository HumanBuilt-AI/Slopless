import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Heart, Maximize2, Pause, Pencil, Play, SkipForward } from 'lucide-react'
import type { Direction } from '@/lib/directions'
import {
  black,
  inkOn,
  pointOfView,
  posterCast,
  posterColors,
  posterLines,
  rgb,
  colorsOf,
  twoLines,
  white,
  type View,
} from '@/lib/point-of-view'
import type { Reference } from '@/lib/model'
import { referenceImage, type State } from './client'
import './point-of-view.css'

const pageName = 'Point of View'
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => 1 - (1 - clamp(t)) ** 4
const vars = (values: Record<string, string | number>) => values as CSSProperties

// Load every picture once and share it between the film, the poster and the text below.
function usePictures(refs: Reference[]) {
  const [urls, set] = useState<Record<string, string>>({})
  const [ready, done] = useState(false)
  const key = refs.map((r) => r.id).join()
  useEffect(() => {
    let active = true
    const made: string[] = []
    done(false)
    // One slow picture shouldn't hold up the film.
    const timer = setTimeout(() => active && done(true), 6000)
    Promise.all(
      refs.map(async (r) => {
        try {
          const url = URL.createObjectURL(await referenceImage(r))
          made.push(url)
          if (!active) return URL.revokeObjectURL(url)
          const image = new Image()
          image.src = url
          await image.decode()
          if (active) set((prev) => ({ ...prev, [r.id]: url }))
        } catch {
          // A missing picture leaves its color field in place.
        }
      }),
    ).then(() => active && done(true))
    return () => {
      active = false
      clearTimeout(timer)
      made.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { urls, ready }
}

/* ---------- Film ---------- */

type Shot =
  | { kind: 'open'; length: number }
  | { kind: 'full' | 'split'; length: number; title: string; ref: Reference }
  | { kind: 'never' | 'strip' | 'headline'; length: number }
function cut(pov: View): Shot[] {
  return [
    { kind: 'open', length: 2.4 },
    ...pov.shots.map(({ title, ref }, i): Shot => {
      // Only wide pictures large enough to fill a screen run edge to edge.
      const wide = ref.width / ref.height >= 1.25 && ref.width >= 900
      return { kind: wide && i % 2 === 0 ? 'full' : 'split', length: i ? 2.7 : 3.4, title, ref }
    }),
    ...(pov.never.length ? [{ kind: 'never', length: 1.6 + pov.never.length * 0.7 } as Shot] : []),
    { kind: 'strip', length: 3.8 },
    { kind: 'headline', length: 2.2 },
  ]
}
function ground(ref: Reference, i: number, pov: View) {
  const colors = colorsOf(ref)
  return colors[i % 3 === 1 ? 0 : Math.min(1, colors.length - 1)] ?? pov.palette.main
}

function Film({
  pov,
  urls,
  author,
  held,
  finish,
}: {
  pov: View
  urls: Record<string, string>
  author: string
  held: boolean
  finish: () => void
}) {
  const root = useRef<HTMLDivElement>(null),
    scrub = useRef<HTMLInputElement>(null),
    time = useRef(0)
  const [playing, play] = useState(true)
  const shots = useMemo(() => cut(pov), [pov])
  const total = shots.reduce((sum, s) => sum + s.length, 0)

  // The whole film is drawn from one number, so it can be scrubbed to any point.
  const draw = useCallback(
    (at: number) => {
      const node = root.current
      if (!node) return
      time.current = clamp(at, 0, total)
      let start = 0
      node.querySelectorAll<HTMLElement>('.pov-shot').forEach((el, i) => {
        const shot = shots[i],
          s = time.current - start,
          q = clamp(s / shot.length)
        const last = i === shots.length - 1
        const on = s >= 0 && (s < shot.length || last)
        start += shot.length
        el.style.visibility = on ? 'visible' : 'hidden'
        if (!on) return
        const picture = el.querySelector<HTMLElement>('.pov-picture')
        const title = el.querySelector<HTMLElement>('.pov-title')
        if (picture) {
          const way = i % 4 < 2 ? 1 : -1
          picture.style.transform = `translate(${mix(1.4, -1.4, q) * way}%, 0) scale(${mix(1.06, 1.17, q)})`
        }
        if (title && (shot.kind === 'full' || shot.kind === 'split')) {
          title.style.transform = `translateY(${(1 - ease(s / 0.7)) * 14}svh)`
          title.style.opacity = String(clamp(s / 0.12))
        }
        if (shot.kind === 'open')
          el.style.setProperty('--in', String(clamp(s / 0.7) * clamp((shot.length - s) / 0.3)))
        if (shot.kind === 'never')
          el.querySelectorAll<HTMLElement>('s').forEach((n, k) =>
            n.style.setProperty('--x', String(ease((s - 0.6 - k * 0.7) / 0.35))),
          )
        if (shot.kind === 'strip') {
          el.querySelectorAll<HTMLElement>('.pov-slat').forEach((n, k) => {
            n.style.transform = `translateY(${(1 - ease((s - k * 0.08) / 0.8)) * (k % 2 ? 100 : -100)}%)`
            n.style.filter = `brightness(${mix(1, 0.4, clamp((s - 1.1) / 0.7))})`
          })
          title!.style.opacity = String(clamp((s - 1.2) / 0.4))
          title!.style.transform = `scale(${mix(1.1, 1, ease((s - 1.2) / 2))})`
        }
        if (shot.kind === 'headline') title!.style.transform = `scale(${mix(1, 1.06, q)})`
      })
      if (scrub.current) scrub.current.value = String((time.current / total) * 1000)
      node.style.setProperty('--sway', `${Math.sin(time.current * 2.1) * 2.5}deg`)
    },
    [shots, total],
  )
  useEffect(() => draw(time.current), [draw, urls])
  useEffect(() => {
    if (!playing || held) return
    let frame = 0,
      before = 0
    function tick(now: number) {
      // A tab left in the background resumes where it stopped.
      if (before) draw(time.current + Math.min(0.1, (now - before) / 1000))
      before = now
      if (time.current >= total) finish()
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, held, draw, total, finish])
  useEffect(() => {
    if (held) return
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.fullscreenElement) finish()
      if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button, input, select')) {
        e.preventDefault()
        play((on) => !on)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [held, finish])

  const { main, second } = pov.palette
  const picture = (ref: Reference) => (
    <div
      className="pov-picture"
      style={{ backgroundImage: urls[ref.id] && `url(${urls[ref.id]})` }}
    />
  )
  return (
    <div className="pov-film" ref={root}>
      <div className="pov-screen" aria-hidden="true">
        {shots.map((shot, i) => {
          if (shot.kind === 'full' || shot.kind === 'split') {
            const bg = shot.kind === 'full' ? black : ground(shot.ref, i, pov)
            const lines = twoLines(shot.title)
            return (
              <div
                key={i}
                className={`pov-shot pov-${shot.kind}${i % 4 > 1 ? ' pov-flip' : ''}`}
                style={vars({
                  '--bg': bg,
                  '--ink': shot.kind === 'full' ? white : inkOn(bg),
                  '--n': Math.max(6, ...lines.map((l) => l.length)),
                })}
              >
                <div className="pov-frame">{picture(shot.ref)}</div>
                {shot.title && (
                  <b className="pov-title">
                    {lines.map((l) => (
                      <span key={l}>{l}</span>
                    ))}
                  </b>
                )}
              </div>
            )
          }
          if (shot.kind === 'open')
            return (
              <div key={i} className="pov-shot pov-open">
                <p>{author ? `${author} presents` : 'From your library'}</p>
              </div>
            )
          if (shot.kind === 'never')
            return (
              <div
                key={i}
                className="pov-shot pov-never"
                style={vars({
                  '--cross': main,
                  '--n': Math.max(...pov.never.map((n) => n.length)),
                })}
              >
                {pov.never.map((n) => (
                  <s key={n}>{n}</s>
                ))}
              </div>
            )
          if (shot.kind === 'strip')
            return (
              <div key={i} className="pov-shot pov-strip" style={vars({ '--n': 8 })}>
                {pov.refs.slice(0, 8).map((r) => (
                  <i
                    key={r.id}
                    className="pov-slat"
                    style={{
                      backgroundColor: colorsOf(r)[0] ?? second,
                      backgroundImage: urls[r.id] && `url(${urls[r.id]})`,
                    }}
                  />
                ))}
                <b className="pov-title">
                  {twoLines(pageName).map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                </b>
              </div>
            )
          const lines = posterLines(pov.headline)
          const bg = posterColors(pov).ground
          return (
            <div
              key={i}
              className="pov-shot pov-headline"
              style={vars({
                '--bg': bg,
                '--ink': posterColors(pov).type,
                '--n': Math.max(4, ...lines.map((l) => l.length)),
                '--rows': lines.length,
              })}
            >
              <b className="pov-title">
                {lines.map((l, k) => (
                  <span key={k}>{l}</span>
                ))}
              </b>
            </div>
          )
        })}
      </div>
      <img className="pov-noodle" src="/cast/noodle.webp" alt="" />
      <div className="pov-controls">
        <button
          className="icon"
          aria-label={playing ? 'Pause film' : 'Play film'}
          onClick={() => play(!playing)}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <input
          ref={scrub}
          type="range"
          min="0"
          max="1000"
          defaultValue="0"
          aria-label="Position in the film"
          onChange={(e) => {
            play(false)
            draw((Number(e.target.value) / 1000) * total)
          }}
        />
        <button className="btn" onClick={finish}>
          <SkipForward /> Skip to poster
        </button>
      </div>
    </div>
  )
}

/* ---------- Poster ---------- */

const seed = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

function Poster({
  pov,
  urls,
  author,
}: {
  pov: View
  urls: Record<string, string>
  author: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const lines = posterLines(pov.headline)
  const { serif, soft, round, quiet, roomy } = pov.look
  const [widths, measure] = useState<number[]>([])
  const words = lines.join('\n')
  useEffect(() => {
    let active = true
    const font = serif ? '500 100px Georgia, serif' : "900 100px 'Big Shoulders Variable'"
    // Each line is sized to the poster's full width, so measure it in the real typeface.
    ;(serif ? Promise.resolve() : document.fonts.load(font, words).then(() => {}))
      .catch(() => {})
      .then(() => {
        const ctx = document.createElement('canvas').getContext('2d')
        if (!active || !ctx) return
        ctx.font = font
        measure(
          words
            .split('\n')
            .map(
              (l) => ctx.measureText(serif ? l : l.toUpperCase()).width / 100 - l.length * 0.025,
            ),
        )
      })
    return () => {
      active = false
    }
  }, [words, serif])
  const colors = posterColors(pov)
  // Pictures that already lead the film lead the poster. Three layouts keep people's posters apart.
  const pieces = posterCast(pov.refs, colors.type).slice(0, roomy ? 3 : 5)
  const layout = seed(pov.refs.map((r) => r.id).join() + words) % 3
  return (
    <div
      ref={root}
      className={`pov-poster pov-layout-${layout}${soft ? ' pov-soft' : ''}${round ? ' pov-round' : ''}${serif ? ' pov-serif' : ''}`}
      role="img"
      aria-label={`${pov.headline}. A poster made from ${pieces.map((r) => r.title).join(', ')}`}
      style={vars({
        '--ground': colors.ground,
        '--type': colors.type,
        '--glow': colors.glow,
        '--panel': colors.panel,
      })}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches)
          return
        const box = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--px', String((e.clientX - box.left) / box.width - 0.5))
        e.currentTarget.style.setProperty('--py', String((e.clientY - box.top) / box.height - 0.5))
      }}
    >
      <i className="pov-panel" />
      {pieces.map((r, i) => (
        <figure
          key={r.id}
          className={'pov-piece pov-piece-' + i}
          style={vars({
            '--back': colorsOf(r)[0] ?? colors.panel,
            '--ratio': clamp(r.width / r.height, 0.62, 1.7),
          })}
        >
          {urls[r.id] && <img src={urls[r.id]} alt="" />}
        </figure>
      ))}
      <b>
        {lines.map((l, i) => {
          const fit = 91 / (widths[i] || l.length * 0.5)
          const cap = [58, 36, 60][i] ?? 50
          return (
            <span
              key={i}
              className={'pov-line pov-line-' + i}
              style={{ fontSize: `${Math.min(fit, cap) * (quiet ? 0.6 : 1)}cqw` }}
            >
              {l}
            </span>
          )
        })}
      </b>
      <small>
        <span>{pageName}</span>
        <span>{author || 'Slopless'}</span>
      </small>
    </div>
  )
}

/* ---------- The long walk ---------- */

const gap = 2600
// Rows fill the wall edge to edge, each as tall as its pictures' shapes ask for.
function hang(refs: Reference[]) {
  const rows = refs.length > 6 ? 3 : 2
  return Array.from({ length: rows }, (_, i) => refs.filter((_, k) => k % rows === i)).map(
    (row) => ({ row, total: row.reduce((sum, r) => sum + shape(r), 0) }),
  )
}
const shape = (r: Reference) => clamp(r.width / r.height, 0.6, 1.9)

function Walk({ pov, urls }: { pov: View; urls: Record<string, string> }) {
  const track = useRef<HTMLElement>(null)
  const { rooms } = pov
  useEffect(() => {
    const node = track.current
    if (!node) return
    const room = node.querySelector<HTMLElement>('.pov-room')!,
      wall = node.querySelector<HTMLElement>('.pov-wall')!,
      hung = node.querySelector<HTMLElement>('.pov-hang')!,
      hint = node.querySelector<HTMLElement>('.pov-hint')!,
      things = [...node.querySelectorAll<HTMLElement>('[data-z]')]
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const colors = [...rooms.map((r) => rgb(r.color)), rgb('#2a1410')]
    let at = -1,
      frame = 0,
      before = 0
    const target = () => {
      const box = node.getBoundingClientRect()
      return clamp((60 - box.top) / (box.height - room.offsetHeight))
    }
    function draw(p: number) {
      const z = clamp(p / 0.86) * (rooms.length * gap - 300),
        out = clamp((p - 0.84) / 0.1)
      for (const el of things) {
        const title = el.tagName === 'B',
          d = Number(el.dataset.z) - z,
          far = title ? 1650 : 2150,
          show = d > 20 && d < far
        el.style.visibility = show ? 'visible' : 'hidden'
        if (!show) continue
        const fade = title ? clamp((d - 480) / 320) : clamp((d - 60) / 260)
        el.style.opacity = String(clamp((far - d) / 450) * fade)
        const x = Number(el.dataset.x) * room.clientWidth,
          y = Number(el.dataset.y) * room.clientHeight
        el.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, ${900 - d}px)`
      }
      const f = z / gap,
        i = Math.min(Math.floor(f), rooms.length - 1),
        k = clamp((f - i - 0.66) / 0.2)
      room.style.backgroundColor = `rgb(${colors[i].map((c, j) => mix(c, colors[i + 1][j], k)).join()})`
      wall.style.visibility = out > 0 ? 'visible' : 'hidden'
      wall.style.opacity = String(out)
      hung.style.transform = `scale(${mix(1.6, 1, ease(out))})`
      hint.style.opacity = String(clamp(1 - p * 30))
      hint.style.visibility = p < 0.03 ? 'visible' : 'hidden'
    }
    // Ease toward the scroll position, then stop until the next scroll.
    function tick(now: number) {
      const goal = target(),
        dt = Math.min(0.1, (now - before) / 1000)
      before = now
      at = at < 0 ? goal : mix(at, goal, 1 - Math.exp(-dt * 7))
      if (Math.abs(goal - at) < 0.0001) at = goal
      draw(at)
      frame = at === goal ? 0 : requestAnimationFrame(tick)
    }
    function wake() {
      if (frame) return
      before = performance.now()
      frame = requestAnimationFrame(tick)
    }
    function start() {
      cancelAnimationFrame(frame)
      frame = 0
      at = -1
      window.removeEventListener('scroll', wake)
      window.removeEventListener('resize', wake)
      // With reduced motion the pictures are simply on the wall.
      if (still.matches) {
        for (const el of [room, wall, hung, hint, ...things]) el.removeAttribute('style')
        return
      }
      window.addEventListener('scroll', wake, { passive: true })
      window.addEventListener('resize', wake)
      wake()
    }
    start()
    still.addEventListener('change', start)
    return () => {
      cancelAnimationFrame(frame)
      still.removeEventListener('change', start)
      window.removeEventListener('scroll', wake)
      window.removeEventListener('resize', wake)
    }
  }, [rooms])
  return (
    <section
      ref={track}
      className="pov-walk"
      style={vars({ '--rooms': rooms.length })}
      aria-label="What you keep saving"
    >
      <div className="pov-room">
        <div className="pov-world" aria-hidden="true">
          {rooms.map((r, i) => (
            <div key={i}>
              {r.title && (
                <b
                  data-x="0"
                  data-y="0"
                  data-z={i * gap + 1200}
                  style={vars({
                    color: inkOn(r.color),
                    '--n': Math.max(6, ...r.title.split(' ').map((w) => w.length)),
                  })}
                >
                  {r.title}
                </b>
              )}
              {r.refs.map((ref, k) => {
                const side = (i + k) % 2 ? 1 : -1
                return (
                  <i
                    key={ref.id}
                    data-x={side * (k ? 0.4 : 0.35)}
                    data-y={k ? 0.08 : -0.06}
                    data-z={i * gap + 1900 + k * 420}
                    style={vars({
                      '--w': clamp(0.5 * Math.sqrt(shape(ref) / 1.4), 0.32, 0.6),
                      aspectRatio: shape(ref),
                      backgroundColor: colorsOf(ref)[0] ?? pov.palette.main,
                      backgroundImage: urls[ref.id] ? `url(${urls[ref.id]})` : '',
                    })}
                  />
                )
              })}
            </div>
          ))}
        </div>
        <div className="pov-wall">
          <div className="pov-hang">
            {hang(pov.refs).map(({ row, total }, i) => (
              <div key={i} style={{ flexGrow: 100 / total }}>
                {row.map((r) => (
                  <span
                    key={r.id}
                    style={{ flexGrow: shape(r) * 10, backgroundColor: colorsOf(r)[0] }}
                  >
                    {urls[r.id] && <img src={urls[r.id]} alt={r.title} />}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <img className="pov-kid" src="/cast/kid.webp" alt="" />
          <div className="pov-sum">
            <h2>What you keep saving</h2>
            {pov.saves.length ? (
              <ul>
                {pov.saves.map(({ label, count }) => (
                  <li key={label}>
                    <b>{label[0].toUpperCase() + label.slice(1)}</b>
                    <span>
                      {count} of {pov.total}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Patterns show up here as your library grows.</p>
            )}
          </div>
        </div>
        <p className="pov-hint" aria-hidden="true">
          Scroll to walk through your references
        </p>
      </div>
    </section>
  )
}

/* ---------- Page ---------- */

export function PointOfView({
  library,
  author,
  paused,
  exit,
  gutCheck,
  edit,
}: {
  library: State
  author?: string
  paused: boolean
  exit: () => void
  gutCheck: () => void
  edit: (direction: Direction) => void
}) {
  const { settings } = library
  const [id, choose] = useState(settings.defaultId)
  const direction = settings.directions.find((d) => d.id === id) ?? settings.directions[0]
  const pov = useMemo(
    () => pointOfView(library, settings, direction),
    [library, settings, direction],
  )
  const { urls, ready } = usePictures(pov.refs)
  const [playing, play] = useState(
    () => pov.ready && !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const stage = useRef<HTMLDivElement>(null)
  const finish = useCallback(() => {
    play(false)
    window.scrollTo(0, 0)
    if (document.fullscreenElement) void document.exitFullscreen()
  }, [])
  const name = author?.trim() ?? ''
  const decided = [...(pov.gut?.favor ?? []), ...(pov.gut?.usability ?? [])]
  return (
    <div className={playing ? 'pov playing' : 'pov'} ref={stage}>
      <header className="pov-bar">
        <button className="text-link" onClick={exit}>
          <ArrowLeft /> Library
        </button>
        {settings.directions.length > 1 && (
          <label>
            <span>Direction</span>
            <select
              aria-label="Direction"
              value={direction.id}
              onChange={(e) => {
                choose(e.target.value)
                play(false)
              }}
            >
              {settings.directions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {playing && document.fullscreenEnabled && (
          <button
            className="text-link"
            onClick={() => void stage.current?.requestFullscreen().catch(() => {})}
          >
            <Maximize2 /> Full screen
          </button>
        )}
      </header>
      {playing ? (
        <>
          <h1 className="pov-hidden">{pageName}</h1>
          {ready ? (
            <Film
              key={direction.id}
              pov={pov}
              urls={urls}
              author={name}
              held={paused}
              finish={finish}
            />
          ) : (
            <div className="pov-film">
              <p className="pov-loading" role="status">
                Loading your references
              </p>
            </div>
          )}
        </>
      ) : pov.ready ? (
        <>
          <section className="pov-stage">
            <Poster pov={pov} urls={urls} author={name} />
            <img className="pov-bottle" src="/cast/bottle.webp" alt="" />
            <div className="pov-side">
              <h1>{pageName}</h1>
              {decided.length ? (
                <>
                  <p>Gut Check shapes how this poster is drawn. So far you lean toward:</p>
                  <ul>
                    {decided.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>
                  This poster comes from your references and your words.{' '}
                  {pov.learns
                    ? 'Play Gut Check and your answers will change its corners, color and type.'
                    : 'Gut Check changes the poster for your default direction only.'}
                </p>
              )}
              <div className="actions">
                {pov.learns && (
                  <button className="btn" onClick={gutCheck}>
                    <Heart /> {decided.length ? 'Keep answering' : 'Play Gut Check'}
                  </button>
                )}
                <button className="btn" onClick={() => play(true)}>
                  <Play /> Play film
                </button>
              </div>
            </div>
          </section>
          <Walk pov={pov} urls={urls} />
          <section className="pov-notes">
            <div>
              <h2>{direction.prefer ? 'In your words' : 'Say it in your words'}</h2>
              {direction.prefer ? (
                <p className="pov-prefer">{direction.prefer}</p>
              ) : (
                <p className="pov-prefer">
                  Write what you reach for and the film will use your lines as its titles.
                </p>
              )}
              <button className="btn" onClick={() => edit(direction)}>
                <Pencil /> Edit direction
              </button>
            </div>
            {direction.avoid && (
              <div>
                <h3>What you avoid</h3>
                <p>{direction.avoid}</p>
              </div>
            )}
            {!!direction.decisions?.length && (
              <div>
                <h3>Decisions you’ve made</h3>
                <ul>
                  {direction.decisions.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          {pov.clashes.length > 0 && (
            <section className="pov-clash">
              <h2>Your words and your gut disagree</h2>
              {pov.clashes.map((c) => (
                <p key={c.picked}>
                  You wrote that you {c.wrote === 'avoid' ? 'avoid' : 'like'} {c.about}, but in Gut
                  Check you leaned toward {c.picked}.
                </p>
              ))}
              <p>When they differ, your written direction leads in briefs.</p>
              <button className="btn" onClick={() => edit(direction)}>
                Edit direction
              </button>
            </section>
          )}
        </>
      ) : (
        <section className="pov-empty">
          <img src="/cast/kid.webp" alt="" />
          <div>
            <h1>{pageName}</h1>
            <p>
              Save at least three references and this page turns them into a short film and a poster
              of your design direction.
            </p>
            <div className="actions">
              <button className="btn primary" onClick={exit}>
                Go to your library
              </button>
              <button className="btn" onClick={() => edit(direction)}>
                <Pencil /> Write your direction
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
