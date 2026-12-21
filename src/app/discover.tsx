import { track, useSearchTracking } from './analytics'
import { preferences } from '@/lib/preferences'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, ClipboardPaste, Info, LoaderCircle, Plus, Search, X } from 'lucide-react'
import type { Reference } from '@/lib/model'
import type { Result } from '@/lib/discovery'
import { api, message, request } from './client'
import { starters } from '@/lib/directions'
import { ActionButton, Modal } from './shared'

const designs = starters.map((r) => ({
  reference: r,
  title: r.title,
  image: '/examples/' + r.example + '.jpg',
  author: r.tags.join(' · '),
  source: '',
}))
const sources = ['Google Images', 'Mobbin', 'Cosmos', 'Art Institute', 'For You'] as const
type Source = (typeof sources)[number]
type Add = (file?: File, source?: string) => void

function SourceBar({ source, select }: { source: Source; select: (name: Source) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = bar.current!
    const active = node.querySelector<HTMLButtonElement>('[aria-pressed=true]')!
    function place() {
      const left = active.offsetLeft
      const end = left + active.offsetWidth
      const previous = parseFloat(node.style.getPropertyValue('--left'))
      // Keep the leading edge ahead of the trailing edge in either direction.
      if (left !== previous) node.dataset.travel = left > previous ? 'right' : 'left'
      node.style.setProperty('--left', left + 'px')
      node.style.setProperty('--end', end + 'px')
      if (
        active.offsetLeft < node.scrollLeft ||
        active.offsetLeft + active.offsetWidth > node.scrollLeft + node.clientWidth
      )
        node.scrollLeft = active.offsetLeft - (node.clientWidth - active.offsetWidth) / 2
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(node)
    node.querySelectorAll('button').forEach((button) => observer.observe(button))
    return () => observer.disconnect()
  }, [source])
  return (
    <div className="sources" ref={bar} role="group" aria-label="Discover sources">
      {sources.map((name) => (
        <button
          key={name}
          aria-label={name}
          aria-pressed={source === name}
          onClick={() => select(name)}
        >
          {name === 'Google Images' || name === 'Art Institute' ? (
            <>
              {name.split(' ')[0]}
              <span> {name.split(' ')[1]}</span>
            </>
          ) : (
            name
          )}
        </button>
      ))}
    </div>
  )
}

function SearchInfo({ source }: { source: Source }) {
  const [open, setOpen] = useState(false)
  const text =
    source === 'For You'
      ? 'We match tags and look for visual patterns shared by a majority of your stars (at least two). Unstar a reference to remove its influence.'
      : source === 'Art Institute'
        ? 'Search public-domain artwork at the Art Institute of Chicago. Your search goes to the museum.'
        : (source === 'Google Images'
            ? 'Search the web with Google Images.'
            : 'Search public ' + source + ' pages indexed by Google Images.') +
          ' Use + to save a preview with its source.'
  return (
    <div
      className="search-info"
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <button
        type="button"
        className="icon"
        aria-label="About this source"
        aria-expanded={open}
        aria-describedby="source-info"
        onFocus={() => setOpen(true)}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setOpen(true)
        }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <Info />
      </button>
      <span role="tooltip" id="source-info" hidden={!open}>
        {text}
      </span>
    </div>
  )
}

type SearchState = { term: string; items?: Result[]; pending?: boolean; error?: string }

export function Discover({ add, references }: { add: Add; references: Reference[] }) {
  const [source, select] = useState<Source>('Google Images')
  const [query, change] = useState('')
  const [cache, save] = useState<Partial<Record<Source, SearchState>>>({})
  const term = query.trim()
  const local = source === 'For You'
  useSearchTracking(local ? term : '', 'For You')
  const web = !local && source !== 'Art Institute'
  const search = cache[source]?.term === term ? cache[source] : undefined
  async function submit() {
    if (local || !term || search?.pending) return
    const requestState = { term, pending: true }
    save((prev) => ({ ...prev, [source]: requestState }))
    function update(state: SearchState) {
      save((prev) => (prev[source] === requestState ? { ...prev, [source]: state } : prev))
    }
    try {
      const items = web
        ? await api({ query: term, scope: source }, '?images')
        : await api({ action: 'discover', query: term })
      update({ term, items })
      track('search', source)
    } catch (error) {
      update({ term, error: message(error) })
    }
  }
  const profile = local ? preferences(references) : null
  const results = profile ? rankedDesigns(profile, term) : search?.items
  return (
    <div className="discover">
      <SourceBar source={source} select={select} />
      <section className="web-search" aria-label="Image search">
        <form
          className="controls"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <fieldset disabled={search?.pending}>
            <SearchBox
              query={query}
              change={change}
              placeholder={
                local
                  ? 'Filter by title or tag'
                  : web
                    ? 'Try editorial layouts or app onboarding'
                    : 'Try poster, landscape, Hokusai…'
              }
            />
          </fieldset>
          {!local && (
            <ActionButton disabled={!term || search?.pending}>
              {search?.pending ? 'Searching…' : 'Search'}
            </ActionButton>
          )}
          <SearchInfo key={source} source={source} />
        </form>
        {search?.error ? (
          <p role="alert">{search.error}</p>
        ) : (
          results?.length === 0 && <p role="status">No matches. Try a broader search.</p>
        )}
        {web && <Capture term={term} add={add} compact={!!results?.length} />}
        {profile?.summary && <p className="helper">Recurring in your stars · {profile.summary}</p>}
        {results && (
          <div className="collection gallery">
            {results.map((item) => (
              <Suggestion key={item.image} item={item} add={add} web={web} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function rankedDesigns(profile: ReturnType<typeof preferences>, term: string) {
  const score = (item: (typeof designs)[number]) => profile.score(item.reference)
  return designs
    .filter((item) => (item.title + ' ' + item.author).toLowerCase().includes(term.toLowerCase()))
    .sort((a, b) => score(b) - score(a))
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

function Capture({ term, add, compact }: { term: string; add: Add; compact: boolean }) {
  const [error, fail] = useState('')
  function review(file?: File) {
    if (!file) return fail('Copy an image first, or choose a file.')
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 4194304)
      return fail('Choose a PNG or JPEG up to 4 MB.')
    fail('')
    add(file)
  }
  async function paste() {
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => t === 'image/png' || t === 'image/jpeg')
        if (type) {
          const blob = await item.getType(type)
          review(
            new File([blob], (term || 'Reference') + (type === 'image/png' ? '.png' : '.jpg'), {
              type,
            }),
          )
          return
        }
      }
      review()
    } catch {
      fail('Paste the image with ⌘V or Ctrl+V, or choose a file.')
    }
  }
  return (
    <section className={compact ? 'capture compact' : 'capture'} aria-label="Save a reference">
      <div>
        {!compact && <h3>Save a reference</h3>}
        <p>
          {compact ? <span>Drop an image here or </span> : 'Paste or drop an image here, or '}
          <button className="text-link" onClick={() => add()}>
            {compact ? 'Choose file' : 'choose a file'}
          </button>
          {!compact && '.'}
        </p>
      </div>
      <ActionButton primary={false} onClick={paste}>
        <ClipboardPaste />
        Paste image
      </ActionButton>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

function Suggestion({ item, add, web = false }: { item: Result; add: Add; web?: boolean }) {
  const [expanded, expand] = useState(false)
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
        aria-label={(web ? 'Preview ' : 'Add ') + item.title}
        onClick={() => (web ? expand(true) : file && add(file, item.source))}
      >
        <div className={'thumb ' + (item.source ? 'art' : '')}>
          {failed ? (
            <span>Image unavailable</span>
          ) : preview ? (
            <>
              <img alt={item.title} src={preview} onError={() => fail(true)} />
              {!web && (
                <i>
                  <Plus />
                </i>
              )}
            </>
          ) : (
            <LoaderCircle className="spin" />
          )}
        </div>
        <div className="caption">
          <h3>{item.title}</h3>
          <p className="metadata">{item.author}</p>
        </div>
      </button>
      {web && file && !failed && (
        <button
          className="icon web-add"
          aria-label={'Add ' + item.title}
          onClick={() => add(file, item.source)}
        >
          <Plus />
        </button>
      )}
      {expanded && file && (
        <Modal title="Image preview" close={() => expand(false)}>
          <div className="web-detail">
            <img src={preview} alt={item.title} />
            <h3>{item.title}</h3>
            <a href={item.source} target="_blank" rel="noreferrer">
              {item.author} ↗
            </a>
            <ActionButton
              onClick={() => {
                expand(false)
                add(file, item.source)
              }}
            >
              <Plus />
              Add preview
            </ActionButton>
          </div>
        </Modal>
      )}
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
