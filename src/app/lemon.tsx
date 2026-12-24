import { useEffect, useRef } from 'react'
import './lemon.css'

export type Mood = 'rest' | 'no' | 'meh' | 'love'
const moods: Mood[] = ['no', 'meh', 'love']
export const moodOf = (vote: number) => moods[vote]
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const layer = (name: string) => (
  <img className={'lemon-' + name} src={'/lemon/' + name + '.webp'} alt="" draggable={false} />
)
// The clay lemon that reacts to votes. It never comments on a design before the vote.
export function Lemon({ mood, beat, say }: { mood: Mood; beat: number; say: string }) {
  const hop = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!beat || mood === 'rest' || still()) return
    if (mood === 'love')
      hop.current?.animate(
        [
          { transform: 'none' },
          { transform: 'scale(1.06,.93)', offset: 0.2 },
          { transform: 'translateY(-7%) scale(.97,1.04)', offset: 0.5 },
          { transform: 'scale(1.05,.95)', offset: 0.8 },
          { transform: 'none' },
        ],
        { duration: 620, easing: 'ease-out' },
      )
    else
      body.current?.animate(
        (mood === 'no' ? [0, -5, 4, -4, 2, 0] : [0, 5, 5, 0]).map((r) => ({
          transform: 'rotate(' + r + 'deg)',
        })),
        { duration: mood === 'no' ? 620 : 950, easing: 'ease-in-out' },
      )
    // Each vote replays the reaction, even when the mood stays the same.
  }, [beat, mood])
  return (
    <div className="lemon" data-mood={mood}>
      <p className="lemon-say" data-empty={!say} role="status">
        {say}
      </p>
      <div className="lemon-figure" aria-hidden="true">
        <div ref={hop} className="lemon-hop">
          {layer('legs')}
          <div ref={body} className="lemon-body-group">
            <div className="lemon-breathe">
              {['leaf', 'body', 'pupils', 'lids', 'closed', 'browl', 'browr'].map((name) => (
                <span key={name}>{layer(name)}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
