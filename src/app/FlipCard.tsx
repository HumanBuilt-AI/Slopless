import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Info, Undo2 } from 'lucide-react'
import './FlipCard.css'

// Modelled on React Bits Flip Card by David Haz (see public/react-bits-license.txt).
// https://www.reactbits.dev/micro/flip-card
// The same spring, drag, flick and tilt without its motion dependency. The glare is left
// out because it would wash over the colours people come here to compare.
const STIFFNESS = 170
const DAMPING = 20
const TILT = 12
const LIFT = 1.03
const STEP = 1 / 240

type Spring = { at: number; speed: number; to: number }
const spring = (at: number): Spring => ({ at, speed: 0, to: at })
function advance(s: Spring) {
  s.speed += (STIFFNESS * (s.to - s.at) - DAMPING * s.speed) * STEP
  s.at += s.speed * STEP
}
const settled = (s: Spring, near: number) =>
  Math.abs(s.to - s.at) < near && Math.abs(s.speed) < near * 10
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Drag = {
  id: number
  x: number
  y: number
  from: number
  target: number
  width: number
  moving: boolean
  samples: { x: number; time: number }[]
}

export function FlipCard({
  label,
  front,
  back,
  flat = false,
  onFlatClick,
}: {
  label: string
  front: React.ReactNode
  back: React.ReactNode
  // Small previews don't turn. They act as one plain button instead.
  flat?: boolean
  onFlatClick: () => void
}) {
  const [flipped, setFlipped] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const moveFocus = useRef(false)
  const turn = useRef(spring(0))
  const tiltX = useRef(spring(0))
  const tiltY = useRef(spring(0))
  const lift = useRef(spring(1))

  const paint = useCallback(() => {
    const node = card.current
    if (!node) return
    const x = tiltX.current.at,
      y = turn.current.at + tiltY.current.at,
      scale = lift.current.at
    // Drop the transform at rest so the image stays pixel sharp.
    node.style.transform =
      x || y || scale !== 1
        ? `perspective(1100px) rotateX(${x}deg) rotateY(${y}deg) scale(${scale})`
        : ''
  }, [])

  const run = useCallback(() => {
    const springs = [turn, tiltX, tiltY, lift].map((s) => s.current)
    if (still()) {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      for (const s of springs) Object.assign(s, spring(s.to))
      paint()
      return
    }
    if (frame.current) return
    let last = performance.now(),
      owed = 0
    const tick = (now: number) => {
      owed += Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      for (; owed >= STEP; owed -= STEP)
        for (const s of springs) if (s !== turn.current || !drag.current?.moving) advance(s)
      const done =
        !drag.current?.moving && springs.every((s) => settled(s, s === lift.current ? 0.001 : 0.05))
      if (done) for (const s of springs) Object.assign(s, spring(s.to))
      paint()
      frame.current = done ? 0 : requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [paint])

  function turnTo(angle: number) {
    const next = Math.abs(Math.round(angle / 180)) % 2 === 1
    turn.current.to = angle
    if (next !== flipped) {
      moveFocus.current = !!root.current?.contains(document.activeElement)
      setFlipped(next)
    }
    run()
  }
  function level() {
    tiltX.current.to = tiltY.current.to = 0
    lift.current.to = 1
    run()
  }

  // The hidden side is inert, so hand keyboard focus to the side now showing.
  useLayoutEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    root.current
      ?.querySelector<HTMLElement>(flipped ? '.flip-return' : '.flip-hit')
      ?.focus({ preventScroll: true })
  }, [flipped])
  useLayoutEffect(() => {
    if (!flat) return
    cancelAnimationFrame(frame.current)
    frame.current = 0
    drag.current = null
    for (const s of [turn, tiltX, tiltY]) s.current = spring(0)
    lift.current = spring(1)
    paint()
    setFlipped(false)
  }, [flat, paint])
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    },
    [],
  )

  function release(event: React.PointerEvent, cancelled: boolean) {
    const held = drag.current
    if (!held || held.id !== event.pointerId) return
    drag.current = null
    if (!held.moving) return
    let target = held.target
    if (!cancelled) {
      const now = event.timeStamp
      const recent = held.samples.filter((s) => now - s.time < 90)
      const first = recent[0],
        last = recent.at(-1)
      const speed =
        first && last && last.time > first.time && now - last.time < 60
          ? (((last.x - first.x) / (last.time - first.time)) * 1000 * 180) / held.width
          : 0
      turn.current.speed = speed
      const nearest = Math.round((turn.current.at + speed * 0.16) / 180) * 180
      // One gesture turns the card over at most once.
      target = Math.max(held.target - 180, Math.min(held.target + 180, nearest))
    }
    turnTo(target)
  }

  return (
    <div
      ref={root}
      className={flat ? 'flip flat' : 'flip'}
      onClickCapture={(event) => {
        // Ignore the click that ends a drag. Keyboard clicks have no detail count.
        if (!dragged.current || !event.detail) return
        dragged.current = false
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={(event) => {
        if (flat) return onFlatClick()
        if ((event.target as Element).closest('[data-keep-side]')) return
        turnTo(turn.current.to + (flipped ? -180 : 180))
      }}
      onPointerDown={(event) => {
        dragged.current = false
        if (flat || drag.current || event.button !== 0 || still()) return
        drag.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          from: 0,
          target: turn.current.to,
          width: event.currentTarget.offsetWidth,
          moving: false,
          samples: [],
        }
      }}
      onPointerMove={(event) => {
        if (flat) return
        const held = drag.current
        if (held?.id === event.pointerId) {
          if (event.pointerType === 'mouse' && !event.buttons) return release(event, true)
          const dx = event.clientX - held.x
          if (!held.moving) {
            if (Math.abs(dx) < (event.pointerType === 'touch' ? 8 : 4)) return
            if (Math.abs(event.clientY - held.y) > Math.abs(dx)) return
            held.moving = dragged.current = true
            held.x = event.clientX
            held.from = turn.current.at
            event.currentTarget.setPointerCapture(event.pointerId)
            level()
          }
          held.samples.push({ x: event.clientX, time: event.timeStamp })
          if (held.samples.length > 30) held.samples.shift()
          turn.current.speed = 0
          turn.current.at = held.from + ((event.clientX - held.x) / held.width) * 180
          return
        }
        if (event.pointerType !== 'mouse' || still()) return
        const box = event.currentTarget.getBoundingClientRect()
        tiltX.current.to = -((event.clientY - box.top) / box.height - 0.5) * TILT
        tiltY.current.to = ((event.clientX - box.left) / box.width - 0.5) * TILT
        lift.current.to = LIFT
        run()
      }}
      onPointerUp={(event) => release(event, false)}
      onPointerCancel={(event) => release(event, true)}
      onPointerLeave={() => {
        if (!drag.current?.moving) drag.current = null
        if (!flat) level()
      }}
    >
      <div ref={card} className="flip-card">
        <div className="thumb" inert={flipped} aria-hidden={flipped}>
          {front}
          <button
            type="button"
            className="flip-hit"
            aria-label={flat ? undefined : `Show details for ${label}`}
            aria-hidden={flat || undefined}
            tabIndex={flat ? -1 : undefined}
          >
            {!flat && (
              <span>
                <Info aria-hidden="true" />
              </span>
            )}
          </button>
        </div>
        {!flat && (
          <div className="flip-back" inert={!flipped} aria-hidden={!flipped}>
            {back}
            <button
              type="button"
              className="icon flip-return"
              aria-label={`Show image for ${label}`}
              title="Show image"
            >
              <Undo2 />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
