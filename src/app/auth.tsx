import { SecretField } from './KeyReveal'
import { GuestGate } from './guest'
import { track } from './analytics'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { copyright } from './brand-mark'
import { authSettings, cloud } from './client'
import { ActionButton, Brand, useAction } from './shared'

const recoveryKey = 'slopless-password-recovery'
const uploadKey = 'slopless-pending-upload'

// Consume only PKCE codes. Never accept access tokens or arbitrary redirect targets from the URL.
async function completeRedirect() {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  const flowId = url.searchParams.get('sb_flow_id')
  const authorization = url.searchParams.get('authorization_id') || ''
  const hash = new URLSearchParams(url.hash.slice(1))
  const failed = url.searchParams.has('error') || hash.has('error')
  if (!code && !failed) return { authorization, problem: '' }

  const clean = new URL('/', url.origin)
  if (authorization) clean.searchParams.set('authorization_id', authorization)
  clean.hash = sessionStorage.getItem(uploadKey) || ''
  sessionStorage.removeItem(uploadKey)
  history.replaceState(history.state, '', clean)
  if (failed || !code)
    return { authorization, problem: 'Sign-in was canceled or the link expired. Please try again.' }

  const auth = cloud!.auth
  let recovery = false
  const { data: listener } = auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') recovery = true
  })
  try {
    const { data, error } = await auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
    if (error)
      return {
        authorization,
        problem:
          'This link could not be verified. Open the latest link in the browser you used to request it, or try again.',
      }
    if (recovery) sessionStorage.setItem(recoveryKey, data.user.id)
    else sessionStorage.removeItem(recoveryKey)
    // Verification may happen days after registration. Social sign-ins use account creation.
    const user = data.user
    const email = user.app_metadata?.provider === 'email'
    const created = email ? user.email_confirmed_at : user.created_at
    if (
      !recovery &&
      created &&
      user.last_sign_in_at &&
      Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(created)) < 5000
    )
      track('signup', email ? 'email' : 'social')
  } finally {
    listener.subscription.unsubscribe()
  }
  return { authorization, problem: '' }
}

export function AuthGate({
  children,
}: {
  children: (email: string, authorization: string) => ReactNode
}) {
  const redirect = useRef<ReturnType<typeof completeRedirect> | null>(null)
  const [account, setAccount] = useState<{ email: string; recovery: boolean; anonymous: boolean }>()
  const [guest, setGuest] = useState(false)
  const [authorization, setAuthorization] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => {
    const handleLink = () => {
      if (location.hash.startsWith('#guest=')) location.reload()
    }
    window.addEventListener('hashchange', handleLink)
    let active = true
    let unsubscribe: (() => void) | undefined
    // A one-use code must survive React's development effect replay. Subscribe only
    // after exchange so a recovery session never flashes the library or MCP consent.
    redirect.current ??= completeRedirect()
    redirect.current
      .catch(() => ({ authorization: '', problem: 'Could not finish sign-in. Please try again.' }))
      .then((result) => {
        if (!active) return
        if (!result.authorization && location.hash.startsWith('#guest=')) setGuest(true)
        setAuthorization(result.authorization)
        setProblem(result.problem)
        const { data } = cloud!.auth.onAuthStateChange((event, session) => {
          if (!active) return
          if (!session) sessionStorage.removeItem(recoveryKey)
          if (event === 'SIGNED_OUT') setGuest(false)
          if (session && !session.user.is_anonymous && location.hash.startsWith('#guest=')) {
            history.replaceState(history.state, '', location.pathname + location.search)
            setGuest(false)
          }
          if (event === 'SIGNED_IN') setProblem('')
          setAccount({
            email: session?.user.email || '',
            anonymous: !!session?.user.is_anonymous,
            recovery: !!session && session.user.id === sessionStorage.getItem(recoveryKey),
          })
        })
        unsubscribe = () => data.subscription.unsubscribe()
      })
    return () => {
      window.removeEventListener('hashchange', handleLink)
      active = false
      unsubscribe?.()
    }
  }, [])
  if (!account)
    return (
      <div className="center" role="status" aria-label="Checking sign-in">
        <LoaderCircle className="spin" />
      </div>
    )
  if (account.email && !account.recovery) return children(account.email, authorization)
  if (!authorization && !account.recovery && (guest || account.anonymous))
    return (
      <GuestGate resume={account.anonymous} back={() => setGuest(false)}>
        {children('Guest', '')}
      </GuestGate>
    )
  return (
    <AccessForm
      guest={() => setGuest(true)}
      key={account.email}
      authorization={authorization}
      problem={problem}
      recoveryEmail={account.email}
      finish={() => {
        sessionStorage.removeItem(recoveryKey)
        setAccount({ ...account, recovery: false })
      }}
    />
  )
}

type Mode = 'login' | 'signup' | 'forgot' | 'verify' | 'sent' | 'reset' | 'updated'
const actions = {
  login: 'Sign in',
  signup: 'Create account',
  forgot: 'Send reset link',
  verify: 'Resend verification email',
  sent: 'Resend reset link',
  reset: 'Update password',
  updated: 'Continue',
}
function AccessForm({
  authorization,
  guest,
  recoveryEmail,
  problem,
  finish,
}: {
  authorization: string
  guest: () => void
  recoveryEmail: string
  problem: string
  finish: () => void
}) {
  const auth = cloud!.auth
  const [mode, setMode] = useState<Mode>(recoveryEmail ? 'reset' : 'login')
  const [email, setEmail] = useState(recoveryEmail)
  const [notice, setNotice] = useState(problem)
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof authSettings>>>()
  const [unavailable, setUnavailable] = useState(false)
  const { run, pending, error, clearError } = useAction()
  const heading = useRef<HTMLHeadingElement>(null)
  const login = mode === 'login',
    signup = mode === 'signup'
  const inbox = mode === 'sent' || mode === 'verify'
  const providers = (['google', 'apple'] as const).filter((p) => settings?.[p])
  const title = {
    login: authorization ? 'Sign in to connect' : 'Sign in to your library',
    signup: 'Create your account',
    forgot: 'Reset your password',
    verify: 'Verify your email',
    sent: 'Check your email',
    reset: 'Choose a new password',
    updated: 'Password updated',
  }[mode]
  useEffect(() => {
    if (recoveryEmail) return
    const controller = new AbortController()
    authSettings(controller.signal)
      .then(setSettings)
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true)
      })
    return () => controller.abort()
  }, [recoveryEmail])
  function change(next: Mode) {
    clearError()
    setNotice('')
    setMode(next)
    requestAnimationFrame(() => heading.current?.focus())
  }
  function destination() {
    const url = new URL('/', location.origin)
    if (authorization) url.searchParams.set('authorization_id', authorization)
    if (location.hash.startsWith('#upload=')) sessionStorage.setItem(uploadKey, location.hash)
    else sessionStorage.removeItem(uploadKey)
    return url.href
  }
  async function submit(form: FormData) {
    const password = String(form.get('password') || '')
    const address = email.trim()
    if (mode === 'updated') return finish()
    if (mode === 'reset') {
      if (password !== form.get('confirm')) throw Error('Passwords do not match.')
      const { error } = await auth.updateUser({ password })
      if (error) throw error
      sessionStorage.removeItem(recoveryKey)
      change('updated')
    } else if (login) {
      const { error } = await auth.signInWithPassword({ email: address, password })
      if (error?.code === 'email_not_confirmed') return change('verify')
      if (error) throw error
    } else if (signup) {
      const { error, data } = await auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: destination() },
      })
      if (error) throw error
      if (!data.session) change('verify')
      else track('signup', 'email')
    } else if (mode === 'verify') {
      const { error } = await auth.resend({
        type: 'signup',
        email: address,
        options: { emailRedirectTo: destination() },
      })
      if (error) throw error
      setNotice('Check your inbox for a new verification link.')
    } else {
      const { error } = await auth.resetPasswordForEmail(address, { redirectTo: destination() })
      if (error) throw error
      if (mode === 'sent') setNotice('Check your inbox for a new reset link.')
      else change('sent')
    }
  }

  return (
    <div className="center access">
      <form
        className="panel stack"
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          setNotice('')
          run(() => submit(data))
        }}
      >
        <Brand />
        <div className="access-heading">
          <h1 tabIndex={-1} ref={heading}>
            {title}
          </h1>
          {login && settings?.signup && (
            <p>
              New to Slopless?{' '}
              <button type="button" disabled={pending} onClick={() => change('signup')}>
                Sign up
              </button>
            </p>
          )}
          {login && settings && !settings.signup && (
            <p>New account registration is currently closed.</p>
          )}
          {login && unavailable && (
            <p role="alert">
              Couldn’t load signup options.{' '}
              <button type="button" onClick={() => location.reload()}>
                Retry
              </button>
            </p>
          )}
          {signup && (
            <p>
              Already have an account?{' '}
              <button type="button" disabled={pending} onClick={() => change('login')}>
                Sign in
              </button>
            </p>
          )}
          {mode === 'forgot' && (
            <p>Enter your email and we’ll send a link to reset your password.</p>
          )}
          {mode === 'verify' && (
            <p>
              Check <strong>{email}</strong> for a verification link. If you already have an
              account, sign in instead.
            </p>
          )}
          {mode === 'sent' && (
            <p>
              If there’s an account for <strong>{email}</strong>, you’ll receive a password reset
              link.
            </p>
          )}
          {inbox && <p>Open the latest link in this browser.</p>}
          {mode === 'reset' && (
            <p>
              Updating the password for <strong>{email}</strong>.
            </p>
          )}
          {mode === 'updated' && <p>You can now sign in with your new password.</p>}
        </div>
        {(login || signup) && providers.length > 0 && (
          <>
            <div className="providers">
              {providers.map((provider) => (
                <ActionButton
                  key={provider}
                  type="button"
                  primary={false}
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      const { error } = await auth.signInWithOAuth({
                        provider,
                        options: { redirectTo: destination() },
                      })
                      if (error) throw error
                    })
                  }
                >
                  <img width="18" height="18" alt="" src={'/' + provider + '.svg'} />
                  Continue with {provider === 'apple' ? 'Apple' : 'Google'}
                </ActionButton>
              ))}
            </div>
            <div className="access-divider">or</div>
          </>
        )}
        {(login || signup || mode === 'forgot') && (
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              readOnly={pending}
            />
          </label>
        )}
        {(login || signup || mode === 'reset') && (
          <div className="access-password">
            <SecretField
              label={mode === 'reset' ? 'New password' : 'Password'}
              key={mode}
              name="password"
              autoComplete={login ? 'current-password' : 'new-password'}
              minLength={login ? undefined : 8}
              required
              readOnly={pending}
              aria-describedby={login ? undefined : 'password-help'}
            />
            {login ? (
              <button type="button" disabled={pending} onClick={() => change('forgot')}>
                Forgot password?
              </button>
            ) : (
              <p className="helper" id="password-help">
                Use at least 8 characters.
              </p>
            )}
          </div>
        )}
        {mode === 'reset' && (
          <SecretField
            label="Confirm new password"
            autoComplete="new-password"
            name="confirm"
            required
            minLength={8}
            readOnly={pending}
          />
        )}
        {error ? <p role="alert">{error}</p> : notice && <p role="status">{notice}</p>}
        <ActionButton type="submit" disabled={pending}>
          {pending && <LoaderCircle className="spin" />}
          {actions[mode]}
        </ActionButton>
        {login && !authorization && (
          <ActionButton type="button" primary={false} disabled={pending} onClick={guest}>
            Continue as guest
          </ActionButton>
        )}
        {(mode === 'forgot' || inbox) && (
          <button type="button" disabled={pending} onClick={() => change('login')}>
            Back to sign in
          </button>
        )}
        {mode === 'reset' && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const { error } = await auth.signOut({ scope: 'local' })
                if (error) throw error
              })
            }
          >
            Cancel and sign out
          </button>
        )}
        <div
          role="navigation"
          aria-label="Slopless help"
          className="flex flex-wrap justify-center gap-5 text-sm underline underline-offset-4"
        >
          <a href="/docs">Guide</a>
          <a href="/privacy">Privacy</a>
          <a href="/support">Support</a>
        </div>
        <p className="text-center text-xs text-[var(--muted)]">{copyright}</p>
      </form>
    </div>
  )
}
