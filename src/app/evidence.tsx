import './evidence.css'
import { designImage } from '@/lib/gut-art'
import { examplesOf, type GutExample } from '@/lib/gut-check'
import type { Learned } from '@/lib/directions'
import type { Reference } from '@/lib/model'
import { pairTask } from '@/lib/gut-pairs'
import { Artwork } from './shared'

const most = 5

// The saved references a line was taken from.
export function LearnedLines({
  lines,
  references,
  remove,
}: {
  lines: Learned[]
  references: Reference[]
  remove?: (line: Learned) => React.ReactNode
}) {
  return (
    <ul className="evidence">
      {lines.map((line, i) => {
        const refs = line.from.flatMap((id) => references.find((r) => r.id === id) ?? [])
        return (
          <li key={i + line.text}>
            <div>
              <small>{line.part}</small>
              <p>{line.text}</p>
            </div>
            {refs.length > 0 && (
              <span className="proof" role="group" aria-label="Seen in">
                {refs.slice(0, most).map((r) => (
                  <span key={r.id} title={r.title}>
                    <Artwork item={r} />
                  </span>
                ))}
                {refs.length > most && <em>+{refs.length - most}</em>}
              </span>
            )}
            {remove?.(line)}
          </li>
        )
      })}
    </ul>
  )
}

// The Gut Check designs that won when a trait was compared.
export function GutLines({
  traits,
  examples,
  open,
}: {
  traits: string[]
  examples?: GutExample[]
  open?: (example: GutExample) => void
}) {
  return (
    <ul className="evidence">
      {traits.map((trait) => {
        const designs = examplesOf(trait, examples).reverse()
        return (
          <li key={trait}>
            <div>
              <p>{trait}</p>
            </div>
            {designs.length > 0 && (
              <span className="proof" role="group" aria-label={'You picked these for ' + trait}>
                {designs.map((design, i) => {
                  const name = pairTask(design.pair)
                  const image = <img src={designImage(design.pair, design.side)} alt={name} />
                  return open ? (
                    <button
                      key={i}
                      type="button"
                      title={name}
                      aria-label={'Inspect ' + name}
                      onClick={() => open(design)}
                    >
                      {image}
                    </button>
                  ) : (
                    <span key={i} title={name}>
                      {image}
                    </span>
                  )
                })}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
