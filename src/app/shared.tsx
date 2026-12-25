import SpecularButton from './SpecularButton'
import { BetaTag, BrandMark } from './brand-mark'
export { BrandMark } from './brand-mark'
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, LoaderCircle, X, ImageOff } from 'lucide-react'
import { PaperIcon, type PaperIconName } from './paper-icon'
import type { Reference } from '@/lib/model'
import { request, referenceClip, message } from './client'

function lightEdge(event: React.PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== 'mouse') return
  const button = event.currentTarget
  const { left, top } = button.getBoundingClientRect()
  button.style.setProperty('--light-at', `${event.clientX - left}px ${event.clientY - top}px`)
}

export function ActionButton({
  primary = true,
  specular = false,
  ...props
}: Omit<React.ComponentProps<'button'>, 'className' | 'onPointerMove'> & {
  primary?: boolean
  specular?: boolean
}) {
  if (primary && specular) {
    return <SpecularButton type="submit" {...props} className="btn primary" />
  }
  return (
    <button
      {...props}
      className={primary ? 'btn primary' : 'btn'}
      onPointerMove={primary && !props.disabled ? lightEdge : undefined}
    />
  )
}

export function Brand({ home }: { home?: () => void }) {
  const wordmark = (
    <>
      <BrandMark />
      Slopless
      <BetaTag />
    </>
  )
  return home ? (
    <button type="button" className="brand" aria-label="Slopless home" onClick={home}>
      {wordmark}
    </button>
  ) : (
    <div className="brand">{wordmark}</div>
  )
}
export function Modal({
  title,
  icon,
  close,
  children,
  wide = false,
}: {
  title: string
  icon?: PaperIconName
  close: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          {icon && <PaperIcon name={icon} />}
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
const projectColors = ['#ff9b69', '#62e0ff', '#a6ee93', '#ffcd53', '#cfb2ff', '#ff9fbc']
export function projectColor(i: number) {
  return projectColors[i % projectColors.length]
}
export function ProjectDot({ i }: { i: number }) {
  return <i aria-hidden="true" style={{ backgroundColor: projectColor(i) }} className="dot" />
}
export function Artwork({ item, onReady }: { item: Reference; onReady?: () => void }) {
  const [src, set] = useState(''),
    [failed, fail] = useState(false)
  const direct = item.example ? '/examples/' + item.example + '.jpg' : ''
  useEffect(() => {
    if (direct) return
    let active = true,
      url = ''
    request('?image=' + encodeURIComponent(item.id))
      .then((r) => r.blob())
      .then((b) => {
        if (active) {
          url = URL.createObjectURL(b)
          set(url)
        }
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [item.id, direct])
  useEffect(() => {
    if (failed) onReady?.()
  }, [failed, onReady])
  if (failed) return <ImageOff aria-label="Image unavailable" />
  return direct || src ? (
    <img alt={item.title} src={direct || src} onLoad={onReady} onError={() => fail(true)} />
  ) : (
    <LoaderCircle className="spin" />
  )
}
export function ClipPlayer({ item }: { item: Reference }) {
  const [src, set] = useState('')
  useEffect(() => {
    let active = true,
      url = ''
    referenceClip(item)
      .then((blob) => {
        if (active) set((url = URL.createObjectURL(blob)))
      })
      // The still stays in place when the moving original cannot load.
      .catch(() => {})
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [item.id])
  if (!src) return <Artwork item={item} />
  return item.clip === 'gif' ? (
    <img alt={item.title} src={src} onError={() => set('')} />
  ) : (
    <video
      aria-label={item.title}
      src={src}
      controls
      autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches}
      loop
      muted
      playsInline
      onError={() => set('')}
    />
  )
}
export function CopyButton({
  value,
  label = 'Copy',
  primary = false,
}: {
  value: string
  label?: string
  primary?: boolean
}) {
  const [copied, set] = useState(false),
    [err, error] = useState('')
  return (
    <>
      <button
        type="button"
        className={primary ? 'btn primary' : 'btn'}
        onPointerMove={primary ? lightEdge : undefined}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            set(true)
            setTimeout(() => set(false), 2200)
          } catch (e) {
            error(message(e))
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? 'Copied' : label}
      </button>
      {err && <p role="alert">{err}</p>}
    </>
  )
}
export function useAction() {
  const [pending, busy] = useState(false),
    [error, set] = useState('')
  async function run(task: () => Promise<void>) {
    if (pending) return
    busy(true)
    set('')
    try {
      await task()
    } catch (e) {
      set(message(e))
    } finally {
      busy(false)
    }
  }
  return { pending, error, run, clearError: () => set('') }
}
export function ProjectSelect({
  projects,
  name,
  onChange,
  onCreate,
  locked = false,
}: {
  projects: string[]
  name: string
  onChange: (name: string) => void
  onCreate: () => void
  locked?: boolean
}) {
  return (
    <label>
      Project
      <select
        required
        disabled={locked}
        value={name}
        onChange={(e) => (e.target.value ? onChange(e.target.value) : onCreate())}
      >
        {projects.map((p) => (
          <option key={p}>{p}</option>
        ))}
        {!locked && <option value="">+ New project…</option>}
      </select>
    </label>
  )
}
