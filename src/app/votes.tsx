import { useEffect, useRef } from 'react'
import './votes.css'

type Move = { part: string; duration: number; frames: string[] }
const turns = (...degrees: number[]) => degrees.map((d) => 'rotate(' + d + 'deg)')
const lifts = (...percents: number[]) => percents.map((p) => 'translateY(' + p + '%)')
// Each character is a stack of still layers. `parts` runs from back to front.
// An eyes layer is drawn twice, once per eye, so each one closes on its own lid.
export const votes: {
  label: string
  name: string
  width: number
  height: number
  parts: string[]
  moves: Move[]
}[] = [
  {
    label: 'Not for me',
    name: 'no',
    width: 194,
    height: 240,
    parts: ['body', 'leaf', 'eyes', 'brow'],
    moves: [
      { part: 'figure', duration: 700, frames: turns(0, -8, 7, -5, 3, 0) },
      { part: 'leaf', duration: 900, frames: turns(0, 12, -10, 6, 0) },
      { part: 'brow', duration: 900, frames: lifts(0, -4, -4, 0) },
    ],
  },
  {
    label: 'Neutral',
    name: 'neutral',
    width: 237,
    height: 240,
    parts: ['body', 'bowl'],
    moves: [
      { part: 'figure', duration: 1100, frames: turns(0, 7, -5, 0) },
      { part: 'bowl', duration: 1100, frames: lifts(0, -5, -5, 0) },
    ],
  },
  {
    label: 'Love it',
    name: 'love',
    width: 358,
    height: 264,
    parts: ['left', 'right', 'body', 'eyes'],
    moves: [
      { part: 'figure', duration: 800, frames: lifts(0, 3, -11, 2, -5, 0) },
      { part: 'left', duration: 800, frames: turns(0, -14, 7, -12, 5, 0) },
      { part: 'right', duration: 800, frames: turns(0, 14, -7, 12, -5, 0) },
    ],
  },
]
export const voteImage = (k: number) => '/votes/' + votes[k].name + '.webp'

/** Plays a character's reaction on top of its idle movement, so it never jumps between the two. */
export function playVote(button?: Element | null) {
  const figure = button?.querySelector('.vote-figure')
  const vote = votes.find((v) => v.name === figure?.getAttribute('data-vote'))
  if (!figure || !vote || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (figure.getAnimations().some((a) => a.id === 'vote')) return
  for (const { part, duration, frames } of vote.moves) {
    const target = part === 'figure' ? figure : figure.querySelector('.vote-' + part)
    target?.animate(
      frames.map((transform) => ({ transform, easing: 'ease-in-out' })),
      { id: 'vote', duration, composite: 'add' },
    )
  }
}

export function VoteButtons({ aim, vote }: { aim: number; vote: (k: number) => void }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The characters look toward the pointer, like the paintbrush helper.
    function look(e: globalThis.PointerEvent) {
      for (const el of row.current?.querySelectorAll<HTMLElement>('.vote-figure') ?? []) {
        const r = el.getBoundingClientRect()
        const aside = (e.clientX - r.x - r.width / 2) / 260
        const above = (e.clientY - r.y - r.height / 2) / 260
        el.style.setProperty('--look-x', Math.max(-1, Math.min(1, aside)).toFixed(3))
        el.style.setProperty('--look-y', Math.max(-1, Math.min(1, above)).toFixed(3))
      }
    }
    window.addEventListener('pointermove', look)
    return () => window.removeEventListener('pointermove', look)
  }, [])
  return (
    <div className="gut-buttons" ref={row}>
      {votes.map(({ label, name, width, height, parts }, k) => (
        <button
          key={name}
          data-aim={aim === k}
          onClick={() => vote(k)}
          onPointerEnter={(e) => e.pointerType === 'mouse' && playVote(e.currentTarget)}
        >
          <span
            className="vote-figure"
            data-vote={name}
            style={{ aspectRatio: width + ' / ' + height }}
            aria-hidden="true"
          >
            {parts.flatMap((part) =>
              (part === 'eyes' ? ['eye-left', 'eye-right'] : [part]).map((layer) => (
                <span key={layer} className={'vote-layer vote-' + layer}>
                  <img src={'/votes/' + name + '-' + part + '.webp'} alt="" draggable={false} />
                </span>
              )),
            )}
          </span>
          {['←', '↑', '→'][k]} {label}
        </button>
      ))}
    </div>
  )
}
