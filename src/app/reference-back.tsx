import { Maximize2, Play } from 'lucide-react'
import { measuredOnly, purposeLines, type Reference } from '@/lib/model'

const kinds = { gif: 'GIF', mp4: 'Video' }
const site = (source: string) => new URL(source).hostname.replace(/^www\./, '')

// What Slopless already knows about a reference, shown on the back of its card.
export function ReferenceBack({ item, open }: { item: Reference; open: () => void }) {
  const purpose = purposeLines(item.purpose)
  const words =
    item.note || purpose.length
      ? [item.note, ...purpose]
      : [measuredOnly(item) ? '' : item.description]
  const lines = words.filter(Boolean)
  return (
    <div className="reference-back">
      {item.colors.length > 0 && (
        <div className="swatches" aria-hidden="true">
          {item.colors.slice(0, 6).map((color, i) => (
            <i key={i} style={{ backgroundColor: color }} />
          ))}
        </div>
      )}
      <div className="words">
        {lines.length ? (
          lines.map((line, i) => (
            <p key={i} className="whitespace-pre-line">
              {line}
            </p>
          ))
        ) : (
          <p>
            {measuredOnly(item)
              ? 'Only colors measured so far. Open it to add a description.'
              : 'No notes yet.'}
          </p>
        )}
      </div>
      <dl>
        {item.logo && (
          <>
            <dt>Logo</dt>
            <dd>Added to {item.project} briefs</dd>
          </>
        )}
        {item.tags.length > 0 && (
          <>
            <dt>Tags</dt>
            <dd>{item.tags.join(', ')}</dd>
          </>
        )}
        {item.source && (
          <>
            <dt>Source</dt>
            <dd>
              <a data-keep-side href={item.source} target="_blank" rel="noreferrer">
                {site(item.source)}
              </a>
            </dd>
          </>
        )}
        <dt className="extra">{item.clip ? kinds[item.clip] : 'Image'}</dt>
        <dd className="extra">
          {item.width} × {item.height}
        </dd>
        <dt className="extra">Added</dt>
        <dd className="extra">
          {new Date(item.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}
        </dd>
      </dl>
      <button type="button" data-keep-side className="btn open-reference" onClick={open}>
        {item.clip ? <Play /> : <Maximize2 />}
        {item.clip ? 'Play' : 'Open'}
      </button>
    </div>
  )
}
