import SpecularButton from './SpecularButton'
import { Lockup } from './brand-mark'
export { BrandMark } from './brand-mark'
import { useEffect, useId, useRef, useState } from 'react'
import { Check, Copy, LoaderCircle, X, ImageOff } from 'lucide-react'
import { AppIcon, type AppIconName } from './app-icon'
import type { Reference } from '@/lib/model'
import { request, referenceClip, referenceImage, message } from './client'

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
  return home ? (
    <button type="button" className="brand" aria-label="Slopless home" onClick={home}>
      <Lockup />
    </button>
  ) : (
    <div className="brand">
      <Lockup />
    </div>
  )
}
export function Modal({
  title,
  about,
  icon,
  close,
  children,
  wide = false,
}: {
  title: string
  about?: string
  icon?: AppIconName
  close: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const line = useId()
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      aria-describedby={about && line}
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
        <header className={about && 'tall'}>
          {icon && <AppIcon name={icon} />}
          <div>
            <h2>{title}</h2>
            {about && <p id={line}>{about}</p>}
          </div>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
// Cut paper: tomato, dusty blue, olive, mustard, plum and clay.
const projectColors = ['#dc4d33', '#6d9cb8', '#929b45', '#e0a83c', '#97608a', '#d99b86']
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
// Loads each picture once, for places that show the same one several times.
export function usePictures(refs: Reference[]) {
  const [urls, set] = useState<Record<string, string>>({})
  const key = refs.map((r) => r.id).join()
  useEffect(() => {
    let active = true
    const made: string[] = []
    refs.forEach(async (r) => {
      try {
        const url = URL.createObjectURL(await referenceImage(r))
        made.push(url)
        if (!active) return URL.revokeObjectURL(url)
        const image = new Image()
        image.src = url
        await image.decode()
        if (active) set((prev) => ({ ...prev, [r.id]: url }))
      } catch {
        // A missing picture leaves its color field in place.
      }
    })
    return () => {
      active = false
      made.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls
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
  describedBy,
  disabled,
}: {
  value: string
  label?: string
  primary?: boolean
  describedBy?: string
  disabled?: boolean
}) {
  const [copied, set] = useState(false),
    [err, error] = useState('')
  return (
    <>
      <button
        type="button"
        className={primary ? 'btn primary' : 'btn'}
        disabled={disabled}
        aria-describedby={describedBy}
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
const briefCopies = {
  chat: {
    label: 'Copy for any AI chat',
    note: 'Copies the whole brief as text. Paste it into any AI tool, such as ChatGPT or Claude. Your reference images aren’t included.',
  },
  agent: {
    label: 'Copy for connected agent',
    note: 'Copies a short request for an agent you’ve connected to Slopless. Ask the agent to confirm which reference images it can see.',
  },
}
// The note is a tooltip with a mouse or keyboard. Touch and narrow screens always show it.
export function BriefCopyButton({
  kind,
  disabled,
  value,
  primary,
}: {
  disabled?: boolean
  kind: keyof typeof briefCopies
  value: string
  primary?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const { label, note } = briefCopies[kind]
  return (
    <div
      className="copy-choice"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={() => setOpen(false)}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setOpen(true)
      }}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        // Close the tooltip first and leave the dialog around it open.
        e.preventDefault()
        setOpen(false)
      }}
    >
      <CopyButton
        disabled={disabled}
        primary={primary}
        value={value}
        label={label}
        describedBy={id}
      />
      <span role="tooltip" id={id} data-open={open}>
        {note}
      </span>
    </div>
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
