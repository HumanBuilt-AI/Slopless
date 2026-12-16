import { useEffect, useState } from 'react'
import { ArrowUpRight, Plus, Search, LoaderCircle } from 'lucide-react'
import type { Result } from '@/lib/discovery'
import { api, request } from './client'
import { starters } from '@/lib/directions'
import { ActionButton, useAction } from './shared'

const designs = starters.map((r) => ({
  title: r.title,
  image: '/examples/' + r.example + '.jpg',
  author: r.tags.join(' · '),
  source: '',
}))
export function Discover({ add }: { add: (file?: File, source?: string) => void }) {
  const [museum, mode] = useState(false)
  const [query, change] = useState('')
  const [results, set] = useState<Result[]>()

  const { run, pending, error, clearError } = useAction()
  const visible = museum
    ? results
    : designs.filter((d) =>
        (d.title + ' ' + d.author).toLowerCase().includes(query.trim().toLowerCase()),
      )
  return (
    <div className="discover">
      <div className="sources">
        {[false, true].map((source) => (
          <button
            key={String(source)}
            aria-pressed={source === museum}
            disabled={pending}
            onClick={() => {
              mode(source)
              change('')
              set(undefined)
              clearError()
            }}
          >
            {source ? 'Art Institute of Chicago' : 'Starter designs'}
          </button>
        ))}
      </div>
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
        <div className="search">
          <Search />
          <input
            type="search"
            aria-label="Search inspiration"
            maxLength={100}
            placeholder={
              museum ? 'Try poster, landscape, Hokusai…' : 'Try editorial, branding, charts…'
            }
            value={query}
            disabled={pending}
            onChange={(e) => {
              change(e.target.value)
              set(undefined)
            }}
          />
        </div>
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

function Suggestion({ item, add }: { item: Result; add: (file: File, source: string) => void }) {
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
    load()
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [item])
  return (
    <article>
      <button
        className="ref"
        disabled={!file || failed}
        aria-label={'Add ' + item.title}
        onClick={() => file && add(file, item.source)}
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
          <p className="metadata">{item.author}</p>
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
