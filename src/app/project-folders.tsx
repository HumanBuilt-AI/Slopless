import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Reference } from '@/lib/model'
import { Artwork, projectColor } from './shared'

export function ProjectFolders({
  ref,
  references,
  projects,
  alphabetical,
  list,
  open,
}: {
  ref: React.Ref<HTMLDivElement>
  references: Reference[]
  projects: string[]
  alphabetical: boolean
  list: boolean
  open: (project: string) => void
}) {
  // The references are already sorted, so the first item sets the cover and date order.
  const groups = new Map<string, Reference[]>()
  for (const item of references) {
    const group = groups.get(item.project)
    if (group) group.push(item)
    else groups.set(item.project, [item])
  }
  for (const name of projects) if (!groups.has(name)) groups.set(name, [])
  const folders = Array.from(groups)
  if (alphabetical) folders.sort(([a], [b]) => a.localeCompare(b))
  return (
    <div ref={ref} className={list ? 'collection list folders' : 'collection gallery folders'}>
      {folders.map(([name, items]) => (
        <article key={name}>
          <ProjectFolder
            key={items[0]?.id ?? 'empty'}
            name={name}
            items={items}
            projectIndex={projects.indexOf(name)}
            open={() => open(name)}
          />
        </article>
      ))}
    </div>
  )
}

function ProjectFolder({
  name,
  items,
  projectIndex,
  open,
}: {
  name: string
  items: Reference[]
  projectIndex: number
  open: () => void
}) {
  const [page, setPage] = useState<number | null>(null)
  const [ready, setReady] = useState('')
  const playing = page !== null
  const cover = items[0]
  const current = items[page ?? 0] ?? cover
  const next = playing ? items[page + 1] : undefined
  const turning = playing && (!next || next.id === ready)

  function stop() {
    setPage(null)
    setReady('')
  }
  function play() {
    if (
      !playing &&
      items.length > 1 &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      setPage(0)
  }
  useEffect(() => {
    if (!playing) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change', stop)
    return () => motion.removeEventListener('change', stop)
  }, [playing])

  // Keep the cover mounted for instant cancellation. Load just one sheet ahead
  // and turn only after it is ready, even on a slow connection.
  const sheets = cover ? [cover] : []
  if (current && current !== cover) sheets.push(current)
  if (next) sheets.push(next)
  return (
    <button
      id={`project-folder-${projectIndex}`}
      className="ref folder"
      aria-label={`Open ${name} folder`}
      aria-describedby={`folder-count-${projectIndex}`}
      onClick={open}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') play()
      }}
      onPointerLeave={stop}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) play()
      }}
      onBlur={stop}
    >
      <span className="folder-stack" aria-hidden="true">
        <svg viewBox="0 0 300 52" preserveAspectRatio="none" fill={projectColor(projectIndex)}>
          <path d="M0 52V18Q0 0 18 0H86C103 0 102 16 119 16H282Q300 16 300 34V52Z" />
        </svg>
        {items.length > 1 && <span className="folder-paper" />}
        <span
          className="folder-art"
          style={cover ? undefined : { backgroundColor: projectColor(projectIndex) }}
        >
          {sheets.map((item) => (
            <span
              key={item.id}
              className={item === current ? 'folder-sheet front' : 'folder-sheet'}
              style={{ backgroundColor: item.colors[0] }}
              data-turn={item === current && turning ? (page === 0 ? 'first' : 'next') : undefined}
              onAnimationEnd={(event) => {
                if (event.target !== event.currentTarget || page === null) return
                if (next) setPage(page + 1)
                else stop()
              }}
            >
              <Artwork item={item} onReady={item === next ? () => setReady(item.id) : undefined} />
            </span>
          ))}
        </span>
      </span>
      <div className="caption">
        <h3>{name}</h3>
        <div className="metadata" id={`folder-count-${projectIndex}`}>
          {items.length} {items.length === 1 ? 'reference' : 'references'}
        </div>
      </div>
      <ChevronRight aria-hidden="true" />
    </button>
  )
}
