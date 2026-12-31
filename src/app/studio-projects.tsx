import { useEffect, useState } from 'react'
import { ArrowUpRight, Files } from 'lucide-react'
import type { BriefSummary, SavedBrief } from '@/lib/briefs'
import type { Portable } from '@/lib/portable'
import { studioBrief } from '@/lib/studio-brief'
import { api, message, type State } from './client'
import { Art } from './creative-history'
import { Artwork } from './shared'
import { BriefDelivery } from './brief-delivery'
import './studio-projects.css'

export function StudioProjects({
  briefs,
  library,
  build,
}: {
  briefs: BriefSummary[]
  library: State
  build: () => void
}) {
  const [id, select] = useState(''),
    [brief, set] = useState<Portable>(),
    [error, fail] = useState('')
  const selected = briefs.find((s) => s.id === id)
  const [source, track] = useState(library)
  useEffect(() => {
    if (!id || !selected) return
    let active = true
    api(undefined, '?brief=' + encodeURIComponent(id))
      .then((next: SavedBrief) => {
        if (!active) return
        if (next.id !== id || next.project !== selected.project)
          throw Error('This brief changed projects. Refresh the project to continue.')
        set(studioBrief(next, source))
      })
      .catch((e) => {
        if (active) {
          fail(message(e))
          select('')
        }
      })
    return () => {
      active = false
    }
  }, [id, selected?.project, source])
  function close() {
    select('')
    set(undefined)
  }
  if (!briefs.length)
    return (
      <div className="empty">
        <Files />
        <h2>Start your first design</h2>
        <p>Build a brief to bring its copy and artwork into Studio.</p>
        <button className="btn" onClick={build}>
          Build a brief
        </button>
      </div>
    )
  const refs = new Map(
    library.references.filter((r) => r.project === briefs[0].project).map((r) => [r.id, r]),
  )
  return (
    <section className="studioShelf" aria-label="Studio briefs">
      <div className="shelfIntro">
        <h2>{briefs.some((s) => s.source) ? 'Designs and briefs' : 'Saved briefs'}</h2>
        <span>Newest first</span>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="shelfGrid">
        {[...briefs]
          .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
          .map((s) => {
            const covers = s.images.flatMap((i) => refs.get(i.id) ?? []).slice(0, 3)
            const active = id === s.id
            return (
              <button
                key={s.id}
                type="button"
                className="shelfCard"
                aria-busy={active}
                disabled={!!id}
                onClick={() => {
                  track(library)
                  fail('')
                  select(s.id)
                }}
              >
                <span
                  className="shelfImages"
                  data-count={s.source ? 1 : covers.length}
                  aria-hidden="true"
                >
                  {s.source ? (
                    <Art id={s.source.id} n={s.source.attempt} title={s.title} />
                  ) : covers.length ? (
                    covers.map((r) => (
                      <span key={r.id}>
                        <Artwork item={r} />
                      </span>
                    ))
                  ) : (
                    <Files />
                  )}
                </span>
                <span className="shelfInfo">
                  <time dateTime={s.created}>
                    {new Date(s.created).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </time>
                  <strong>{s.title}</strong>
                </span>
                <span className="shelfFoot">
                  <span>
                    {s.source ? (
                      'Editable design'
                    ) : (
                      <>
                        {s.images.length} reference{s.images.length === 1 ? '' : 's'}
                      </>
                    )}
                  </span>
                  <b>
                    {active ? 'Opening…' : 'Open in Studio'}
                    <ArrowUpRight size={16} />
                  </b>
                </span>
              </button>
            )
          })}
      </div>
      {selected && brief && (
        <BriefDelivery briefId={id} brief={brief} onStudioClose={close}>
          {null}
        </BriefDelivery>
      )}
    </section>
  )
}
