import { useEffect, useRef, useState } from 'react'
import { Check, Copy, LoaderCircle, X, ImageOff } from 'lucide-react'
import type { Reference } from '@/lib/model'
import { request, cloud, message } from './client'

function lightEdge(event: React.PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== 'mouse') return
  const button = event.currentTarget
  const { left, top } = button.getBoundingClientRect()
  button.style.setProperty('--light-at', `${event.clientX - left}px ${event.clientY - top}px`)
}

export function ActionButton({
  primary = true,
  ...props
}: Omit<React.ComponentProps<'button'>, 'className' | 'onPointerMove'> & { primary?: boolean }) {
  return (
    <button
      {...props}
      className={primary ? 'btn primary' : 'btn'}
      onPointerMove={primary && !props.disabled ? lightEdge : undefined}
    />
  )
}

export function Brand() {
  return (
    <div className="brand">
      <svg width="32" height="32" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
        <path d="M98 4H34A30 30 0 0 0 34 64H66A2 2 0 0 1 66 68H24.96L19.4933 74.6667H66A8.6667 8.6667 0 0 0 66 57.3333H34A23.3333 23.3333 0 0 1 34 10.6667H92.5333Z" />
        <path
          fillOpacity="0.84"
          d="M89.2533 14.6667H34A19.3333 19.3333 0 0 0 34 53.3333H66A12.6667 12.6667 0 0 1 66 78.6667H16.2133L10.7467 85.3333H66A19.3333 19.3333 0 0 0 66 46.6667H34A12.6667 12.6667 0 0 1 34 21.3333H83.7867Z"
        />
        <path
          fillOpacity="0.68"
          d="M80.5067 25.3333H34A8.6667 8.6667 0 0 0 34 42.6667H66A23.3333 23.3333 0 0 1 66 89.3333H7.4667L2 96H66A30 30 0 0 0 66 36H34A2 2 0 0 1 34 32H75.04Z"
        />
      </svg>
      Slopless
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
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
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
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
export function ProjectDot({ i }: { i: number }) {
  return (
    <i
      aria-hidden="true"
      style={{
        backgroundColor: ['#ff9b69', '#62e0ff', '#a6ee93', '#ffcd53', '#cfb2ff', '#ff9fbc'][i % 6],
      }}
      className="dot"
    />
  )
}
export function Artwork({ item }: { item: Reference }) {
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
  if (failed) return <ImageOff aria-label="Image unavailable" />
  return direct || src ? (
    <img alt={item.title} src={direct || src} onError={() => fail(true)} />
  ) : (
    <LoaderCircle className="spin" />
  )
}
export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, set] = useState(false),
    [err, error] = useState('')
  return (
    <>
      <button
        type="button"
        className="btn"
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
  locked = false,
}: {
  projects: string[]
  name: string
  onChange: (name: string) => void
  locked?: boolean
}) {
  return (
    <label>
      Project
      <select required disabled={locked} value={name} onChange={(e) => onChange(e.target.value)}>
        {projects.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </select>
    </label>
  )
}
export function Login({ authorizationId }: { authorizationId: string }) {
  const { run, pending, error } = useAction()
  return (
    <div className="center">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          run(async () => {
            const { error } = await cloud!.auth.signInWithPassword({
              email: String(data.get('email')),
              password: String(data.get('password')),
            })
            if (error) throw error
          })
        }}
      >
        <Brand />
        <h2>{authorizationId ? 'Sign in to connect' : 'Sign in to your library'}</h2>
        <label>
          Email
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" name="password" required />
        </label>
        {error && <p role="alert">{error}</p>}
        <ActionButton disabled={pending}>Sign in</ActionButton>
        <p className="helper">Access is limited to invited accounts.</p>
      </form>
    </div>
  )
}
