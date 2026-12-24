import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import './SourceStack.css'

// React Bits Source Stack by David Haz (see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Micro/SourceStack
// Each source is a page of content instead of a link. The pages share one grid
// cell, so the panel keeps its height when you switch between them.
export interface Source {
  name: string
  icon: ReactNode
  content: ReactNode
}

type Props = {
  label: string
  sources: Source[]
  active: number
  onSelect: (index: number) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SourceStack({ label, sources, active, onSelect, open, onOpenChange }: Props) {
  const id = useId()
  const count = sources.length
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowLeft: (active + count - 1) % count,
      ArrowRight: (active + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key]
    if (!open || next === undefined) return
    event.preventDefault()
    onSelect(next)
    const focused = event.target as HTMLElement
    if (focused.matches('.source-mark'))
      event.currentTarget.querySelectorAll<HTMLElement>('.source-mark')[next].focus()
  }
  return (
    <div
      className="source-stack"
      data-open={open || undefined}
      style={{ '--count': count } as React.CSSProperties}
    >
      <div className="source-bar" role="group" aria-label={label} onKeyDown={move}>
        <button
          type="button"
          className="source-toggle"
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? 'Collapse ' + label : count + ' ' + label}
          onClick={() => onOpenChange(!open)}
        >
          <span>
            {count} {label}
          </span>
          <ChevronDown />
        </button>
        {sources.map(({ name, icon }, index) => (
          <button
            key={name}
            type="button"
            className="source-mark"
            style={{ '--at': index } as React.CSSProperties}
            aria-label={name}
            title={name}
            aria-pressed={active === index}
            inert={!open}
            onClick={() => onSelect(index)}
          >
            {icon}
          </button>
        ))}
        <div className="source-arrows" inert={!open}>
          <button
            type="button"
            aria-label="Previous"
            onClick={() => onSelect((active + count - 1) % count)}
          >
            <ChevronLeft />
          </button>
          <button type="button" aria-label="Next" onClick={() => onSelect((active + 1) % count)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div id={id} className="source-clip" inert={!open}>
        <div className="source-pages">
          {sources.map(({ name, content }, index) => (
            <div
              key={name}
              className="source-page"
              data-side={index < active ? 'before' : index > active ? 'after' : undefined}
              inert={index !== active}
            >
              <div className="source-head">
                <strong>{name}</strong>
                <span>
                  {index + 1} / {count}
                </span>
              </div>
              {content}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
