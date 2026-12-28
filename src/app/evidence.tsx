import './evidence.css'
import { designImage } from '@/lib/gut-art'
import { examplesOf, type GutExample } from '@/lib/gut-check'
import type { Learned } from '@/lib/directions'
import type { Reference } from '@/lib/model'
import { pairTask, type Side } from '@/lib/gut-pairs'
import { photoById, photoCredit, photoSource, photoSrc, type Photo } from '@/lib/gut-photos'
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

// What a Gut Check design looks like, whether it is drawn or a real image.
export type Shown = { src: string; name: string; photo?: Photo }
export function shown(design: GutExample, side: Side = design.side): Shown {
  if ('pair' in design) return { src: designImage(design.pair, side), name: pairTask(design.pair) }
  const photo = photoById(design.photo)!
  return { src: photoSrc(photo.id), name: photo.name, photo }
}

// The Gut Check designs that won when a trait was compared. Real ones keep their credit.
export function GutLines({
  traits,
  examples,
  open,
}: {
  traits: string[]
  examples?: GutExample[]
  open?: (design: Shown) => void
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
                {designs.map((example, i) => {
                  const design = shown(example)
                  const { src, name, photo } = design
                  const image = <img src={src} alt={name} />
                  const title = name + (photo ? '. ' + photoCredit(photo) : '')
                  if (open)
                    return (
                      <button
                        key={i}
                        type="button"
                        title={title}
                        aria-label={'Inspect ' + name}
                        onClick={() => open(design)}
                      >
                        {image}
                      </button>
                    )
                  if (!photo)
                    return (
                      <span key={i} title={title}>
                        {image}
                      </span>
                    )
                  const source = photoSource(photo)
                  return (
                    <a
                      key={i}
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={title + ', from ' + source.name}
                    >
                      {image}
                    </a>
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
