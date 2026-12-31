import { studioEnabled } from '@/lib/features'
import { studioBrief } from '@/lib/studio-brief'
import type { Portable } from '@/lib/portable'
import { BriefDelivery } from './brief-delivery'
import './saved-briefs.css'
import { useEffect, useState } from 'react'
import { ArrowRight, FileText, ImageOff, LoaderCircle, Pencil, Trash2 } from 'lucide-react'
import type { BriefSummary, SavedBrief } from '@/lib/briefs'
import { optionsFor } from '@/lib/directions'
import { api, message, type State } from './client'
import { BriefText } from './forms'
import { ActionButton, Artwork, BriefCopyButton, useAction } from './shared'

const day = (created: string) =>
  new Date(created).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

export function SavedBriefs({
  briefs,
  library,
  open,
  build,
}: {
  briefs: BriefSummary[]
  library: State
  open: (brief: BriefSummary) => void
  build: () => void
}) {
  if (!briefs.length)
    return (
      <div className="empty">
        <FileText />
        <h2>No briefs yet</h2>
        <p>Every brief you generate for this project is saved here.</p>
        <button className="btn" onClick={build}>
          Build a brief
        </button>
      </div>
    )
  const images = new Map(optionsFor(library).map((item) => [item.id, item]))
  return (
    <ul className="saved-briefs" aria-label="Saved briefs">
      {briefs.map((brief) => {
        const cover = brief.images.map(({ id }) => images.get(id)).find((item) => !!item)
        return (
          <li key={brief.id}>
            <button aria-label={'Open brief ' + brief.title} onClick={() => open(brief)}>
              <span className="brief-cover" aria-hidden="true">
                {cover ? <Artwork item={cover} /> : <FileText />}
              </span>
              <span>
                <strong>{brief.title}</strong>
                <small>
                  <time dateTime={brief.created}>{day(brief.created)}</time> · {brief.direction}
                </small>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function SavedBriefView({
  summary,
  library,
  renamed,
  removed,
  reuse,
}: {
  summary: BriefSummary
  library: State
  renamed: (title: string) => void
  removed: () => void
  reuse: (brief: SavedBrief) => void
}) {
  const [editing, edit] = useState<Portable>()
  const [brief, show] = useState<SavedBrief>()
  const [problem, fail] = useState('')
  const [attempt, retry] = useState(0)
  const [title, type] = useState<string>()
  const [deleting, confirm] = useState(false)
  const { run, error, pending, clearError } = useAction()
  useEffect(() => {
    let active = true
    api(undefined, '?brief=' + summary.id)
      .then((next) => active && show(next))
      .catch((e) => active && fail(message(e)))
    return () => {
      active = false
    }
  }, [summary.id, attempt])
  const images = new Map(optionsFor(library).map((item) => [item.id, item]))
  const groups = [
    { name: 'References', items: summary.images.filter((image) => !image.preview) },
    { name: 'Project previews', items: summary.images.filter((image) => image.preview) },
  ].filter((group) => group.items.length)
  return (
    <div className="brief saved-brief stack pad">
      {title === undefined ? (
        <div className="saved-title">
          <div>
            <h3>{summary.title}</h3>
            <p className="helper">
              {summary.project} · {summary.direction} ·{' '}
              <time dateTime={summary.created}>{day(summary.created)}</time>
            </p>
          </div>
          <button
            className="icon edit-project"
            aria-label="Rename brief"
            title="Rename brief"
            onClick={() => type(summary.title)}
          >
            <Pencil />
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const saved = await api({ action: 'rename-brief', id: summary.id, title })
              renamed(saved.title)
              type(undefined)
            })
          }}
        >
          <label>
            Brief name
            <input
              required
              autoFocus
              maxLength={100}
              value={title}
              onFocus={(e) => e.target.select()}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <div className="project-buttons">
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() => {
                clearError()
                type(undefined)
              }}
            >
              Cancel
            </button>
            <ActionButton type="submit" disabled={pending || !title.trim()}>
              Save name
            </ActionButton>
          </div>
        </form>
      )}
      {brief ? (
        <>
          <BriefText text={brief.text} task={brief.portable?.publication?.task ?? brief.task} />
          {brief.portable && brief.portable.project === brief.project ? (
            <BriefDelivery briefId={brief.id} brief={{ ...brief.portable, text: brief.text }}>
              {null}
            </BriefDelivery>
          ) : (
            <>
              {studioEnabled && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => edit(studioBrief(brief, library))}
                >
                  Open in Studio
                </button>
              )}
              {studioEnabled && editing && (
                <BriefDelivery
                  briefId={brief.id}
                  brief={editing}
                  onStudioClose={() => edit(undefined)}
                >
                  {null}
                </BriefDelivery>
              )}
              <BriefCopyButton
                primary
                kind="chat"
                value={
                  'Historical text only. No files attached. Request any required originals before producing artwork.\n' +
                  brief.text
                }
              />
            </>
          )}
          <div className="brief-copy">
            <button className="btn" onClick={() => reuse(brief)}>
              Use as a starting point <ArrowRight />
            </button>
            <p className="helper">
              This is the brief as it was generated. To use your current references and Direction,
              or to refresh the files and project guidelines, use it as a starting point.
            </p>
          </div>
        </>
      ) : problem ? (
        <div className="stack">
          <p role="alert">{problem}</p>
          <button
            className="btn"
            onClick={() => {
              fail('')
              retry(attempt + 1)
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <LoaderCircle className="spin" aria-label="Loading brief" />
      )}
      {groups.map((group) => (
        <section key={group.name} className="saved-images" aria-label={group.name}>
          <h4>{group.name}</h4>
          <div className="preview-grid">
            {group.items.map(({ id, title }) => {
              const item = images.get(id)
              return (
                <figure key={id}>
                  <div className="sample">
                    {item ? <Artwork item={item} /> : <ImageOff aria-hidden="true" />}
                  </div>
                  <figcaption>
                    <strong>{title}</strong>
                    {!item && <span>No longer in your library</span>}
                  </figcaption>
                </figure>
              )
            })}
          </div>
        </section>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="project-buttons saved-delete">
        {deleting ? (
          <>
            <span>Permanently delete this brief?</span>
            <button className="btn" disabled={pending} onClick={() => confirm(false)}>
              Keep
            </button>
            <button
              className="btn primary danger-bg"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await api({ action: 'delete-brief', id: summary.id })
                  removed()
                })
              }
            >
              Delete
            </button>
          </>
        ) : (
          <button className="danger" onClick={() => confirm(true)}>
            <Trash2 />
            Delete brief
          </button>
        )}
      </div>
    </div>
  )
}
