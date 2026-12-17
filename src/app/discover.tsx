import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, LoaderCircle, Plus, RefreshCw, Search, X } from 'lucide-react'
import type { Result } from '@/lib/discovery'
import { recommend, type Feed } from '@/lib/recommendations'
import { api, message, request, type State } from './client'
import { starters } from '@/lib/directions'
import { ActionButton, useAction } from './shared'

const designs = starters.map((r) => ({
  title: r.title,
  image: '/examples/' + r.example + '.jpg',
  author: r.tags.join(' · '),
  source: '',
}))
const sources = ['For you', 'Starter designs', 'Art Institute of Chicago'] as const
type Add = (file?: File, source?: string, tags?: string[]) => void

export function Discover({ library, add }: { library: State; add: Add }) {
  const [source, setSource] = useState<(typeof sources)[number]>('For you')
  return (
    <div className="discover">
      <div className="sources" role="group" aria-label="Discover sources">
        {sources.map((name) => (
          <button key={name} aria-pressed={name === source} onClick={() => setSource(name)}>
            {name}
          </button>
        ))}
      </div>
      {source === 'For you' ? (
        <ForYou library={library} add={add} />
      ) : (
        <Browse key={source} museum={source === 'Art Institute of Chicago'} add={add} />
      )}
      <p className="elsewhere">
        Found something on{' '}
        <a href="https://www.cosmos.so/" target="_blank" rel="noreferrer">
          Cosmos <ArrowUpRight />
        </a>
        ? <button onClick={() => add()}>Add a screenshot</button> and paste the source link.
      </p>
    </div>
  )
}

function SearchBox({
  query,
  change,
  placeholder,
}: {
  query: string
  change: (q: string) => void
  placeholder: string
}) {
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        aria-label="Search inspiration"
        maxLength={100}
        placeholder={placeholder}
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      {query && (
        <button type="button" className="icon" aria-label="Clear search" onClick={() => change('')}>
          <X />
        </button>
      )}
    </div>
  )
}

const galleries = ['All sites', 'One Page Love', 'Awwwards', 'Siteinspire'] as const
const batch = 12
function ForYou({ library, add }: { library: State; add: Add }) {
  const [gallery, setGallery] = useState<(typeof galleries)[number]>('All sites')
  const [feed, setFeed] = useState<Feed>()
  const [error, fail] = useState('')
  const [pending, busy] = useState(true)
  const [refresh, reload] = useState(0)
  const [query, search] = useState('')
  const [limit, show] = useState(batch)
  const { settings, references } = library
  const [choice, choose] = useState(settings.defaultId)
  const direction = settings.directions.find((d) => d.id === choice)

  useEffect(() => {
    let active = true
    async function load() {
      busy(true)
      fail('')
      try {
        const data = await api(undefined, '?feed')
        if (active) setFeed(data)
      } catch (e) {
        if (active) fail(message(e))
      } finally {
        if (active) busy(false)
      }
    }
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 3600000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [refresh])

  const { ranked, hasPreferences } = useMemo(
    () => recommend(feed?.items ?? [], references, direction),
    [feed, references, direction],
  )
  const all = gallery === 'All sites'
  const sites = all ? ranked : ranked.filter(({ item }) => item.author === gallery)
  const visible = sites.filter(({ item }) =>
    [item.title, item.author, ...item.tags]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <p>
        {!direction
          ? 'The latest websites from Awwwards, Siteinspire and One Page Love.'
          : hasPreferences
            ? 'Websites matched to your preferences and selected references.'
            : 'Showing recent websites. Set your preferences in Directions to personalize this feed.'}
      </p>
      <div className="gallery-filters" role="group" aria-label="Filter by website gallery">
        {galleries.map((name) => (
          <button
            key={name}
            aria-pressed={gallery === name}
            onClick={() => {
              setGallery(name)
              show(batch)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="controls feed-controls">
        <SearchBox
          query={query}
          placeholder={
            all ? 'Search recent sites, styles or sources' : 'Search recent ' + gallery + ' sites'
          }
          change={(q) => {
            search(q)
            show(batch)
          }}
        />
        <label className="feed-direction">
          <select
            aria-label="Feed direction"
            value={choice}
            onChange={(e) => {
              choose(e.target.value)
              show(batch)
            }}
          >
            <optgroup label="Directions">
              {settings.directions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </optgroup>
            <option value="">Newest first</option>
          </select>
          <ChevronDown />
        </label>
        <button
          className="icon"
          aria-label="Refresh feed"
          title="Refresh feed"
          disabled={pending}
          onClick={() => reload(refresh + 1)}
        >
          <RefreshCw className={pending ? 'spin' : ''} />
        </button>
      </div>
      {pending && !feed && <p role="status">Loading designs…</p>}
      {error ? (
        <p role="alert">
          {error}{' '}
          <button className="text-link" onClick={() => reload(refresh + 1)}>
            Try again
          </button>
        </p>
      ) : (
        !!feed?.unavailable.length && (
          <p role="status">Temporarily unavailable — {feed.unavailable.join(', ')}</p>
        )
      )}
      {feed && !visible.length && !feed.unavailable.includes(gallery) && (
        <p role="status">
          {sites.length
            ? 'No matches. Try a different style or source.'
            : all
              ? 'You’ve saved every site in this feed. Check back for new designs.'
              : 'No new sites from ' + gallery + '. Try another gallery.'}
        </p>
      )}
      <div className="collection gallery feed-gallery" aria-busy={pending}>
        {visible.slice(0, limit).map(({ item, match }) => (
          <Suggestion
            key={item.source + item.image + refresh}
            item={item}
            add={add}
            tags={item.tags}
            detail={
              match
                ? 'Matches ' + match.toLowerCase()
                : item.tags[0] ||
                  new Date(item.published).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })
            }
          />
        ))}
      </div>
      {limit < visible.length && (
        <div className="more-designs">
          <ActionButton primary={false} onClick={() => show(limit + batch)}>
            Show more designs
          </ActionButton>
        </div>
      )}
    </>
  )
}

function Browse({ museum, add }: { museum: boolean; add: Add }) {
  const [query, change] = useState('')
  const [results, set] = useState<Result[]>()
  const { run, pending, error, clearError } = useAction()
  const visible = museum
    ? results
    : designs.filter((d) =>
        (d.title + ' ' + d.author).toLowerCase().includes(query.trim().toLowerCase()),
      )
  return (
    <>
      <p>
        {museum
          ? 'Search public-domain artwork for color, illustration and composition. Your search goes to the museum.'
          : 'Browse nine sample designs. Choose one to save your own copy with notes.'}
      </p>
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault()
          if (!museum || !query.trim()) return
          run(async () => {
            set(undefined)
            set(await api({ action: 'discover', query: query.trim() }))
          })
        }}
      >
        <fieldset disabled={pending}>
          <SearchBox
            query={query}
            change={(q) => {
              change(q)
              set(undefined)
              clearError()
            }}
            placeholder={
              museum ? 'Try poster, landscape, Hokusai…' : 'Try editorial, branding, charts…'
            }
          />
        </fieldset>
        {museum && (
          <ActionButton disabled={!query.trim() || pending}>
            {pending ? 'Searching…' : 'Search'}
          </ActionButton>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {visible?.length === 0 && <p role="status">No matches. Try a broader search.</p>}
      <div className="collection gallery">
        {visible?.map((item) => (
          <Suggestion item={item} key={item.image} add={add} />
        ))}
      </div>
    </>
  )
}

function Suggestion({
  item,
  add,
  tags,
  detail,
}: {
  item: Result
  add: Add
  tags?: string[]
  detail?: string
}) {
  const card = useRef<HTMLElement>(null)
  const [file, set] = useState<File>()
  const [preview, show] = useState('')
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true,
      url = ''
    async function load() {
      try {
        const res = await (item.source ? request(item.image) : fetch(item.image))
        if (!res.ok) throw Error()
        const blob = await res.blob()
        if (!active) return
        if (blob.type !== 'image/jpeg' || blob.size > 4194304) throw Error()
        url = URL.createObjectURL(blob)
        show(url)
        set(new File([blob], item.title.slice(0, 100) + '.jpg', { type: 'image/jpeg' }))
      } catch {
        if (active) fail(true)
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        load()
      },
      { rootMargin: '500px' },
    )
    observer.observe(card.current!)
    return () => {
      active = false
      observer.disconnect()
      if (url) URL.revokeObjectURL(url)
    }
  }, [item.image, item.source, item.title])
  return (
    <article ref={card}>
      <button
        className="ref"
        disabled={!file || failed}
        aria-label={'Add ' + item.title}
        onClick={() => file && add(file, item.source, tags?.slice(0, 8))}
      >
        <div className={'thumb ' + (item.source ? 'art' : '')}>
          {failed ? (
            <span>Image unavailable</span>
          ) : preview ? (
            <>
              <img alt={item.title} src={preview} onError={() => fail(true)} />
              <i>
                <Plus />
              </i>
            </>
          ) : (
            <LoaderCircle className="spin" />
          )}
        </div>
        <div className="caption">
          <h3>{item.title}</h3>
          <p className="metadata">
            {item.author}
            {detail && ' · ' + detail}
          </p>
        </div>
      </button>
      {item.source && (
        <a
          href={item.source}
          aria-label={'View source for ' + item.title}
          target="_blank"
          rel="noreferrer"
          className="icon favorite"
        >
          <ArrowUpRight />
        </a>
      )}
    </article>
  )
}
