import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ClipboardPaste, LoaderCircle, Plus, Search, X } from 'lucide-react'
import type { Result } from '@/lib/discovery'
import { api, request } from './client'
import { starters } from '@/lib/directions'
import { ActionButton, Modal, useAction } from './shared'

const designs = starters.map((r) => ({
  title: r.title,
  image: '/examples/' + r.example + '.jpg',
  author: r.tags.join(' · '),
  source: '',
}))
const sources = ['Web search', 'Starter designs', 'Art Institute of Chicago'] as const
type Add = (file?: File, source?: string) => void

export function Discover({ add }: { add: Add }) {
  const [source, setSource] = useState<(typeof sources)[number]>('Web search')
  return (
    <div className="discover">
      <div className="sources" role="group" aria-label="Discover sources">
        {sources.map((name) => (
          <button key={name} aria-pressed={name === source} onClick={() => setSource(name)}>
            {name}
          </button>
        ))}
      </div>
      {source === 'Web search' ? (
        <WebSearch add={add} />
      ) : (
        <Browse key={source} museum={source === 'Art Institute of Chicago'} add={add} />
      )}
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

function WebSearch({ add }: { add: Add }) {
  const [query, change] = useState('')
  const [error, fail] = useState('')
  const term = query.trim()
  const [scope, select] = useState('Google Images')
  const [results, setResults] = useState<Result[]>()
  const search = useAction()
  function reset() {
    setResults(undefined)
    search.clearError()
  }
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
    <section className="web-search" aria-label="Image search">
      <fieldset className="web-scopes" disabled={search.pending} aria-label="Search source">
        {['Google Images', 'Mobbin', 'Cosmos'].map((name) => (
          <button
            key={name}
            aria-pressed={scope === name}
            onClick={() => {
              if (scope !== name) {
                select(name)
                reset()
              }
            }}
          >
            {name}
          </button>
        ))}
      </fieldset>
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault()
          if (!term) return
          search.run(async () => {
            setResults(undefined)
            setResults(await api({ query: term, scope }, '?images'))
          })
        }}
      >
        <fieldset disabled={search.pending}>
          <SearchBox
            query={query}
            change={(value) => {
              change(value)
              reset()
            }}
            placeholder="Try editorial layouts or app onboarding"
          />
        </fieldset>
        <ActionButton disabled={!term || search.pending}>
          {search.pending ? 'Searching…' : 'Search'}
        </ActionButton>
      </form>
      {search.error ? (
        <p role="alert">{search.error}</p>
      ) : results?.length === 0 ? (
        <p role="status">
          No matches.{' '}
          {scope === 'Google Images'
            ? 'Try a broader search.'
            : 'Try Google Images for more results.'}
        </p>
      ) : (
        <p role="status">
          {scope === 'Google Images'
            ? 'Search the web with Google Images.'
            : 'Search public ' + scope + ' pages indexed by Google Images.'}{' '}
          {results && 'Save a preview with its source using +.'}
        </p>
      )}
      {results && (
        <div className="collection gallery">
          {results.map((item) => (
            <Suggestion key={item.image} item={item} add={add} web />
          ))}
        </div>
      )}
      <div
        className="capture"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          review(e.dataTransfer.files[0])
        }}
      >
        <div>
          <h3>Save a reference</h3>
          <p>
            Paste or drop an image here, or{' '}
            <button className="text-link" onClick={() => add()}>
              choose a file
            </button>
            .
          </p>
        </div>
        <ActionButton primary={false} onClick={paste}>
          <ClipboardPaste />
          Paste image
        </ActionButton>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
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
