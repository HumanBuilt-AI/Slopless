import type { StaticImageData } from 'next/image'
import archive from '../../public/examples/archive.jpg'
import forma from '../../public/examples/forma.jpg'
import goodside from '../../public/examples/goodside.jpg'
import ledger from '../../public/examples/ledger.jpg'

type Point = [x: number, y: number]
/** What the paint marks on the picture: an underline through points, or a ring (center, radii). */
type Mark = { line: Point[] } | { ring: [x: number, y: number, rx: number, ry: number] }
type Note = { icon: string; text: string; mark: Mark }

// Marks use each picture's own 1200 x 840 pixels. The order runs down the page, so strokes don't cross.
export const references: { image: StaticImageData; backing: string; notes: Note[] }[] = [
  {
    image: forma,
    backing: '#c9c9c6',
    notes: [
      {
        icon: 'word',
        text: 'Let one huge word lead',
        mark: {
          line: [
            [45, 342],
            [380, 350],
            [700, 340],
            [1080, 338],
          ],
        },
      },
      { icon: 'photo', text: 'Keep photos black and white', mark: { ring: [860, 585, 225, 185] } },
      {
        icon: 'corner',
        text: 'Tuck details in a corner',
        mark: {
          line: [
            [32, 826],
            [160, 831],
            [300, 824],
          ],
        },
      },
    ],
  },
  {
    image: goodside,
    backing: '#c4b3eb',
    notes: [
      {
        icon: 'menu',
        text: 'Keep the menu tiny',
        mark: {
          line: [
            [520, 98],
            [620, 104],
            [715, 100],
            [960, 118],
          ],
        },
      },
      { icon: 'face', text: 'Give the brand a face', mark: { ring: [892, 425, 266, 266] } },
      {
        icon: 'stack',
        text: 'Stack a tight headline',
        mark: {
          line: [
            [45, 618],
            [250, 628],
            [460, 616],
            [660, 735],
          ],
        },
      },
    ],
  },
  {
    image: ledger,
    backing: '#dcef8f',
    notes: [
      {
        icon: 'total',
        text: 'Put the total first',
        mark: {
          line: [
            [84, 392],
            [230, 398],
            [385, 390],
            [700, 300],
            [900, 226],
          ],
        },
      },
      {
        icon: 'lime',
        text: 'Save the bright color for one thing',
        mark: { ring: [1053, 478, 150, 150] },
      },
      {
        icon: 'bars',
        text: 'Line up every bar',
        mark: {
          line: [
            [84, 752],
            [400, 758],
            [850, 750],
          ],
        },
      },
    ],
  },
  {
    image: archive,
    backing: '#b9824d',
    notes: [
      { icon: 'spot', text: 'Light one object', mark: { ring: [545, 335, 152, 240] } },
      {
        icon: 'ital',
        text: 'Mix in one italic',
        mark: {
          line: [
            [45, 506],
            [180, 514],
            [312, 504],
            [470, 700],
            [800, 712],
          ],
        },
      },
      {
        icon: 'cap',
        text: 'Keep captions quiet',
        mark: {
          line: [
            [925, 812],
            [1040, 818],
            [1160, 810],
          ],
        },
      },
    ],
  },
]

// Everything below is in hundredths of the stage width, and in seconds.
// The card's place and the notes' width match reference-transform.css.
const card = { x: 1, y: 5, width: 65, turn: -0.03 }
/** The left middle of each note. */
export const spots: Point[] = [
  [60, 12.5],
  [63.5, 29.5],
  [58.5, 46.5],
]
const noteWidth = 36
/** Where the bristles are while the paintbrush stands and cheers. */
const home: Point = [44, 55]
const lean = -122
const beat = 8.4
const starts = [0.75, 2.15, 3.55]
const paintTime = 1.12
const cheer = 4.95
const leave = 7.85
const steps = 150
const canvasBox = { margin: 4, height: 72 }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const mix = (a: number, b: number, v: number) => a + (b - a) * v
function smooth(v: number) {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
/** Overshoots a little before it settles on 1. */
function pop(v: number) {
  const t = clamp(v) - 1
  return 1 + 2.2 * t ** 3 + 1.2 * t ** 2
}
function random(n: number) {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

/** From a picture's pixels to the stage, following the tilt of the front card. */
function place([x, y]: Point): Point {
  const unit = card.width / 1200
  const dx = (x - 600) * unit
  const dy = (y - 420) * unit
  const [c, s] = [Math.cos(card.turn), Math.sin(card.turn)]
  return [card.x + card.width / 2 + dx * c - dy * s, card.y + 420 * unit + dx * s + dy * c]
}

/** A smooth curve through the points, cut into even steps so the brush keeps its pace. */
function trace(points: Point[]) {
  const raw: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [b, c] = [points[i], points[i + 1]]
    const a = points[i - 1] ?? b
    const d = points[i + 2] ?? c
    const at = (n: 0 | 1, t: number) =>
      0.5 *
      (2 * b[n] +
        (c[n] - a[n]) * t +
        (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t ** 2 +
        (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
    for (let k = 0; k < 24; k++) raw.push([at(0, k / 24), at(1, k / 24)])
  }
  raw.push(points[points.length - 1])
  const lengths = [0]
  for (let i = 1; i < raw.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]))
  let k = 0
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const want = (lengths[lengths.length - 1] * i) / steps
    while (k < raw.length - 2 && lengths[k + 1] < want) k++
    const t = (want - lengths[k]) / (lengths[k + 1] - lengths[k] || 1)
    return [mix(raw[k][0], raw[k + 1][0], t), mix(raw[k][1], raw[k + 1][1], t)]
  })
}

/** The path from a mark on the picture to its note, and how wide the paint is along it. */
function makeStroke(mark: Mark, row: number) {
  const [x, y] = spots[row]
  let points: Point[]
  if ('ring' in mark) {
    const [cx, cy, rx, ry] = mark.ring
    // Starts at the lower right, goes once around counterclockwise and leaves toward the note.
    points = Array.from({ length: 13 }, (_, i) => {
      const angle = 0.42 - (i / 12) * Math.PI * 1.93
      const grow = 1 + i * 0.006
      return place([cx + Math.cos(angle) * rx * grow, cy + Math.sin(angle) * ry * grow])
    })
  } else points = mark.line.map(place)
  const last = points[points.length - 1]
  if (last[0] < x - 9) points.push([mix(last[0], x, 0.6), mix(last[1], y + 1.5, 0.5)])
  points.push([x + 3, y + 0.8], [x + noteWidth * 0.55, y - 0.4], [x + noteWidth + 2.2, y - 1.4])
  const path = trace(points)
  // A ring can reach under the note's edge before it is done, so only the last stretch widens.
  let under = steps
  while (under > 0 && path[under][0] > x - 6) under--
  const wide = path.map(([px], i) => (i < under ? 1.5 : mix(1.5, 6.2, smooth((px - x + 0.5) / 8))))
  const covers = path.findIndex(([px], i) => i > under && px > x + noteWidth * 0.45) / steps
  return { path, wide, covers, seed: row * 40 }
}
type Stroke = ReturnType<typeof makeStroke>
const strokes = references.map(({ notes }) => notes.map(({ mark }, row) => makeStroke(mark, row)))

/** Paints one stroke as separate hairs. `from` moves up when the paint is wiped away. */
function paint(
  pen: CanvasRenderingContext2D,
  { path, wide, seed }: Stroke,
  from: number,
  to: number,
) {
  const a = Math.round(clamp(from) * steps)
  const b = Math.round(clamp(to) * steps)
  if (b - a < 2) return
  const at = (i: number, side: number): Point => {
    const p = path[Math.max(0, i - 1)]
    const q = path[Math.min(steps, i + 1)]
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const w = (wide[i] / 2) * side
    return [path[i][0] - ((q[1] - p[1]) / length) * w, path[i][1] + ((q[0] - p[0]) / length) * w]
  }
  const hairs = 13
  pen.lineCap = 'round'
  for (let h = 0; h < hairs; h++) {
    const side = (h / (hairs - 1)) * 2 - 1
    // Each hair starts and lifts at its own point, which leaves the ragged ends of a real stroke.
    const first = a + Math.round(random(seed + h) * 3 * (0.4 + side ** 2))
    const end = b - Math.round(random(seed + h + 50) * 7 * (0.3 + side ** 2))
    const shade = random(seed + h + 90)
    pen.strokeStyle = shade < 0.25 ? '#e95f12' : shade > 0.8 ? '#ff9450' : '#ff7a2b'
    const thick = (1.25 + random(seed + h + 130) * 0.7) / hairs
    for (let i = first; i < end; i += 3) {
      const j = Math.min(end, i + 3)
      pen.lineWidth = wide[i] * thick
      pen.beginPath()
      pen.moveTo(...at(i, side))
      pen.lineTo(...at(Math.round((i + j) / 2), side))
      pen.lineTo(...at(j, side))
      pen.stroke()
    }
  }
}

// Where a card sits by how many turns away it is: gone, in front, then two waiting behind.
const seats = [
  { x: -26, y: -7, turn: -13, scale: 0.82, opacity: 0 },
  { x: 0, y: 0, turn: (card.turn * 180) / Math.PI, scale: 1, opacity: 1 },
  { x: 2.5, y: -3.4, turn: 2.6, scale: 0.96, opacity: 1 },
  { x: -1.5, y: -4.6, turn: -5.5, scale: 0.93, opacity: 1 },
  { x: 0, y: -2, turn: 0, scale: 0.88, opacity: 0 },
]
function seat(away: number) {
  const i = Math.min(seats.length - 2, Math.max(0, Math.floor(away) + 1))
  const [p, q] = [seats[i], seats[i + 1]]
  const v = clamp(away + 1 - i)
  const at = (key: keyof typeof p) => mix(p[key], q[key], v)
  return { x: at('x'), y: at('y'), turn: at('turn'), scale: at('scale'), opacity: at('opacity') }
}

/** The middle of the bristles, the turn of the figure and how far it is off the page. */
function pose(now: number, index: number) {
  if (now >= leave) {
    now -= beat
    index = (index + 1) % references.length
  }
  const tip = (row: number, v: number) => strokes[index][row].path[Math.round(clamp(v) * steps)]
  for (const [row, start] of starts.entries()) {
    const v = (now - start) / paintTime
    if (v >= 0 && v <= 1)
      return { tip: tip(row, smooth(v)), turn: lean + Math.sin(v * Math.PI * 2) * 9, lift: 0 }
  }
  const hops = [
    { t0: leave - beat, t1: starts[0], from: home, to: tip(0, 0), turn: [0, lean], lift: 7 },
    ...[0, 1].map((row) => ({
      t0: starts[row] + paintTime,
      t1: starts[row + 1],
      from: tip(row, 1),
      to: tip(row + 1, 0),
      turn: [lean, lean],
      lift: 6,
    })),
    {
      t0: starts[2] + paintTime,
      t1: cheer + 0.25,
      from: tip(2, 1),
      to: home,
      turn: [lean, 0],
      lift: 12,
    },
  ]
  const hop = hops.find(({ t0, t1 }) => now >= t0 && now <= t1)
  if (!hop) return { tip: home, turn: 0, lift: 0 }
  const v = smooth((now - hop.t0) / (hop.t1 - hop.t0))
  const lift = Math.sin(v * Math.PI)
  return {
    tip: [mix(hop.from[0], hop.to[0], v), mix(hop.from[1], hop.to[1], v) - lift * hop.lift],
    turn: mix(hop.turn[0], hop.turn[1], v),
    lift,
  }
}

/**
 * Runs the scene on the elements in reference-transform.tsx. Every frame is worked out from one
 * clock, so it can stop anywhere. With reduced motion it shows the first reference, finished.
 */
export function startIntro(stage: HTMLElement) {
  const cards = [...stage.querySelectorAll<HTMLElement>('.reference-stream img')]
  const notes = [...stage.querySelectorAll<HTMLElement>('li')]
  const brush = stage.querySelector<HTMLElement>('.intro-brush')!
  const shadow = stage.querySelector<HTMLElement>('.intro-shadow')!
  const canvas = stage.querySelector('canvas')!
  const pen = canvas.getContext('2d')
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let painted = ''

  function draw(clock: number, still: boolean) {
    const index = Math.floor(clock / beat) % references.length
    const now = clock % beat
    const swap = still ? 0 : smooth((now - leave) / (beat - leave))
    cards.forEach((el, i) => {
      const away = (i - index + references.length) % references.length
      const s = seat(away - swap)
      el.style.transform = `translate(${s.x}cqw, ${s.y}cqw) rotate(${s.turn}deg) scale(${s.scale})`
      el.style.opacity = String(s.opacity)
      el.style.zIndex = String(references.length - away)
    })

    const wipe = still ? 0 : smooth((now - leave + 0.15) / 0.5)
    const done = starts.map((start) => (still ? 1 : smooth((now - start) / paintTime)))
    const size = stage.clientWidth * Math.min(2, window.devicePixelRatio || 1)
    // The paint is the costly part, so it is redrawn only when it changes.
    const next = [index, wipe, ...done, size].join()
    if (pen && size && next !== painted) {
      painted = next
      const width = Math.round((size * (100 + canvasBox.margin * 2)) / 100)
      const height = Math.round((size * canvasBox.height) / 100)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, width, height)
      pen.setTransform(size / 100, 0, 0, size / 100, (canvasBox.margin * size) / 100, 0)
      strokes[index].forEach((stroke, row) => {
        if (done[row] && wipe < 1) paint(pen, stroke, wipe, done[row])
      })
    }

    notes.forEach((el, i) => {
      const row = i % 3
      // The note lands as the bristles pass its middle.
      const covered = starts[row] + paintTime * mix(0.5, 1, strokes[index][row].covers)
      const v = still ? 1 : (now - covered) / 0.42
      const out = still ? 0 : smooth((now - leave + 0.25 - row * 0.06) / 0.35)
      const shown = Math.floor(i / 3) === index && v > 0 && out < 1
      el.style.visibility = shown ? 'visible' : 'hidden'
      if (!shown) return
      const p = pop(v)
      const turn = [-1.6, 1.3, -0.8][row] - (1 - p) * 9
      el.style.opacity = String(Math.min(1, v * 5) * (1 - out))
      el.style.transform = `translate(${out * 6}cqw, -50%) rotate(${turn}deg) scale(${mix(0.55, 1, p)})`
    })

    const { tip, turn, lift } = still ? { tip: home, turn: 0, lift: 0 } : pose(now, index)
    // Twelve frames of kicking legs, then twenty-eight of cheering (see scripts/intro-frames.mts).
    const frame =
      turn < lean / 2
        ? Math.floor(clock * 14) % 12
        : 12 + (still ? 9 : Math.floor(clamp((now - cheer - 0.1) / 2.2) * 27.9))
    brush.style.backgroundPosition = `${((frame % 8) / 7) * 100}% ${(Math.floor(frame / 8) / 4) * 100}%`
    brush.style.transform = `translate(${tip[0]}cqw, ${tip[1]}cqw) rotate(${turn}deg) scale(${1 + lift * 0.05})`
    shadow.style.opacity = String(clamp(1 + turn / 40) * (1 - lift * 0.7))
  }

  let clock = 0
  let last = 0
  let request = 0
  let playing = true
  let ready = false
  let stopped = false
  function frame(now: number) {
    request = requestAnimationFrame(frame)
    // A tab that was in the background picks up where it left off.
    if (last) clock += Math.min(0.1, (now - last) / 1000)
    last = now
    draw(clock, false)
  }
  function update() {
    cancelAnimationFrame(request)
    if (stopped) return
    last = 0
    draw(clock, calm.matches)
    if (ready && playing && !calm.matches) request = requestAnimationFrame(frame)
  }
  const observer = new ResizeObserver(() => draw(clock, calm.matches))
  observer.observe(stage)
  calm.addEventListener('change', update)
  update()
  // Paint should not appear before the brush that makes it. If the picture fails, the scene still runs.
  const picture = new Image()
  picture.onload = picture.onerror = () => {
    ready = true
    update()
  }
  picture.src = '/intro/brush.webp'
  return {
    play(on: boolean) {
      playing = on
      update()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(request)
      observer.disconnect()
      calm.removeEventListener('change', update)
    },
  }
}
