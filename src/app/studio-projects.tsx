import { useEffect, useState } from 'react'
import type { BriefSummary, SavedBrief } from '@/lib/briefs'
import { api, message } from './client'
import { BriefDelivery } from './brief-delivery'

export function StudioProjects({ briefs, build }: { briefs: BriefSummary[]; build: () => void }) {
  const [id, select] = useState(''),
    [brief, set] = useState<SavedBrief>(),
    [error, fail] = useState('')
  const selected = briefs.find((s) => s.id === id)
  useEffect(() => {
    let active = true
    if (id)
      api(undefined, '?brief=' + encodeURIComponent(id))
        .then((next) => {
          if (active) set(next)
        })
        .catch((e) => {
          if (active) fail(message(e))
        })
    return () => {
      active = false
    }
  }, [id])
  return (
    <div className="stack pad">
      <h2>Studio</h2>
      <p>Choose a saved brief to edit posters and reopen revisions.</p>
      <button type="button" onClick={build}>
        Build a brief
      </button>
      {briefs.map((s) => (
        <div key={s.id}>
          <button
            type="button"
            aria-expanded={id === s.id}
            onClick={() => {
              fail('')
              set(undefined)
              select(id === s.id ? '' : s.id)
            }}
          >
            {s.title}
          </button>
          {selected === s &&
            (error ? (
              <p role="alert">{error}</p>
            ) : !brief ? (
              <p>Opening brief…</p>
            ) : brief.id === id &&
              brief.project === s.project &&
              brief.portable?.project === s.project ? (
              <BriefDelivery
                studioOnly
                briefId={id}
                brief={{ ...brief.portable, text: brief.text }}
              >
                {null}
              </BriefDelivery>
            ) : (
              <p>Rebuild this older or moved brief to refresh the asset selection.</p>
            ))}
        </div>
      ))}
    </div>
  )
}
