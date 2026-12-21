import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cloud } from './client'
import { ActionButton, Brand, useAction } from './shared'

const invalid = 'This code is invalid, expired or full. Ask for a new invitation.'
export function GuestGate({
  resume,
  back,
  children,
}: {
  resume: boolean
  back: () => void
  children: ReactNode
}) {
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(true)
  const [notice, setNotice] = useState('')
  const { pending, error, run } = useAction()
  const initial = useRef<Promise<boolean> | null>(null)
  async function enter(value: string) {
    const invitation = value.replace(/[\s-]/g, '').toUpperCase()
    if (!/^[A-F0-9]{16}$/.test(invitation))
      throw Error('Enter the 16 characters from your invitation.')
    const db = cloud!
    const {
      data: { session },
    } = await db.auth.getSession()
    if (session && !session.user.is_anonymous) throw Error('You’re already signed in.')
    if (!session) {
      const { error } = await db.auth.signInAnonymously()
      if (error) throw Error('Guest access is unavailable. Try again later.')
    }
    const { data, error } = await db.rpc('slo_redeem', { invitation })
    if (error) throw Error('Couldn’t check the invitation. Please retry.')
    if (!data) throw Error(invalid)
    return true
  }
  useEffect(() => {
    let active = true
    initial.current ??= (async () => {
      const code = new URLSearchParams(location.hash.slice(1)).get('guest')
      if (code) history.replaceState(history.state, '', location.pathname)
      if (resume) {
        const { data, error } = await cloud!.rpc('slo_guest_active')
        if (data) return true
        if (error) throw Error('Couldn’t check guest access. Refresh to retry.')
        if (!code) throw Error('Guest access ended. Enter a new code to continue.')
      }
      return code ? enter(code) : false
    })()
    initial.current
      .then((ok) => {
        if (active) setReady(ok)
      })
      .catch((e) => {
        if (active) setNotice(e.message)
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [resume])
  useEffect(() => {
    if (!ready) return
    const check = async () => {
      const { data, error } = await cloud!.rpc('slo_guest_active')
      if (!error && !data) {
        setReady(false)
        setNotice('Guest access ended. Enter a new code to continue.')
      }
    }
    const timer = setInterval(check, 60000)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [ready])
  if (ready) return children
  if (checking)
    return (
      <div className="center" role="status">
        Checking invitation…
      </div>
    )
  return (
    <div className="center access">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault()
          const code = String(new FormData(e.currentTarget).get('code'))
          setNotice('')
          run(async () => {
            await enter(code)
            setReady(true)
          })
        }}
      >
        <Brand />
        <div className="access-heading">
          <h1>Try Slopless</h1>
          <p>
            Your guest library is private to this browser until the invitation expires. No signup
            needed.
          </p>
        </div>
        <label>
          Guest code
          <input
            name="code"
            autoComplete="off"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            required
            readOnly={pending}
          />
        </label>
        {(error || notice) && <p role="alert">{error || notice}</p>}
        <ActionButton disabled={pending} type="submit">
          {pending ? 'Checking…' : 'Open guest library'}
        </ActionButton>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              if (resume) await leaveGuest()
              back()
            })
          }
        >
          Back to sign in
        </button>
      </form>
    </div>
  )
}
export async function leaveGuest() {
  const { error } = await cloud!.auth.signOut({ scope: 'local' })
  if (error) throw error
}
type Invite = { id: string; code: string; uses: number; capacity: number; expires: string }
export function Invitations() {
  const [admin, setAdmin] = useState(false)
  const [items, setItems] = useState<Invite[]>([])
  const [status, setStatus] = useState('')
  const { run, pending, error } = useAction()
  async function load() {
    const { data, error } = await cloud!
      .from('slo_invites')
      .select('id,code,uses,capacity,expires')
      .eq('revoked', false)
      .gt('expires', new Date().toISOString())
      .order('expires', { ascending: false })
    if (error) throw Error('Couldn’t load invitations.')
    setItems(data)
  }
  useEffect(() => {
    cloud!.auth.getSession().then(({ data }) => {
      if (data.session?.user.app_metadata.guest_admin === true) {
        setAdmin(true)
        run(load)
      }
    })
  }, [])
  if (!admin) return null
  return (
    <section className="stack">
      <h3>Guest invitations</h3>
      <p className="helper">
        Each invitation lasts seven days. Each browser gets a separate library. Revoking ends access
        for everyone using that invitation.
      </p>
      {[1, 10].map((capacity) => (
        <ActionButton
          key={capacity}
          type="button"
          primary={false}
          disabled={pending}
          onClick={() =>
            run(async () => {
              const { error } = await cloud!.from('slo_invites').insert({ capacity })
              if (error) throw Error('Couldn’t create invitation.')
              setStatus('Invitation created.')
              await load()
            })
          }
        >
          Invite {capacity === 1 ? 'one guest' : 'up to 10 guests'}
        </ActionButton>
      ))}
      {items.map((i) => {
        const code = i.code.match(/.{4}/g)!.join('-')
        return (
          <div className="stack" key={i.id}>
            <strong>{code}</strong>
            <p className="helper">
              {i.uses} of {i.capacity} used · Expires {new Date(i.expires).toLocaleString()}
            </p>
            {['code', 'link'].map((kind) => (
              <ActionButton
                key={kind}
                type="button"
                primary={false}
                disabled={pending || i.uses >= i.capacity}
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(
                      kind === 'code' ? code : location.origin + '/?visit=1#guest=' + code,
                    )
                    setStatus(kind === 'code' ? 'Code copied.' : 'Link copied.')
                  })
                }
              >
                Copy {kind}
              </ActionButton>
            ))}
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (confirm('End access for everyone on this invitation?'))
                  run(async () => {
                    const { error } = await cloud!
                      .from('slo_invites')
                      .update({ revoked: true })
                      .eq('id', i.id)
                      .select('id')
                      .single()
                    if (error) throw Error('Couldn’t revoke invitation.')
                    setStatus('Access revoked.')
                    await load()
                  })
              }}
            >
              Revoke invitation
            </button>
          </div>
        )
      })}
      {error ? <p role="alert">{error}</p> : <p role="status">{status}</p>}
    </section>
  )
}
