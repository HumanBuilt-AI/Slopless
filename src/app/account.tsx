import { GooeyNav } from './GooeyNav'
import { gutDraftKey } from '@/lib/gut-check'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { cloud } from './client'
import { ActionButton, useAction } from './shared'

const profileFields = 'display_name,bio,specialty,avatar'
const blank = { display_name: '', bio: '', specialty: '', avatar: null as string | null }
type Profile = typeof blank

export function useProfile(guest = false) {
  const [profile, setProfile] = useState<Profile>()
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, reload] = useState(0)
  useEffect(() => {
    if (!cloud || guest) return
    let current = true
    cloud
      .from('slo_profiles')
      .select(profileFields)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!current) return
        if (error) setUnavailable(true)
        else setProfile(data ?? blank)
      })
    return () => {
      current = false
    }
  }, [attempt, guest])
  return {
    profile,
    setProfile,
    unavailable,
    retry: () => {
      setUnavailable(false)
      reload(attempt + 1)
    },
  }
}

export function Avatar({ profile, email }: { profile?: Profile; email: string }) {
  const initials = (profile?.display_name || email.split('@')[0])
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  return (
    <span className="avatar" aria-hidden="true">
      {profile?.avatar?.startsWith('data:image/jpeg;base64,') ? (
        <img src={profile.avatar} alt="" />
      ) : (
        initials
      )}
    </span>
  )
}

async function thumbnail(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 4_194_304)
    throw Error('Choose a PNG, JPEG or WebP up to 4 MB.')
  const image = await createImageBitmap(file).catch(() => {
    throw Error('This image could not be opened.')
  })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const context = canvas.getContext('2d')
    if (!context) throw Error('Could not prepare your photo.')
    const size = Math.min(image.width, image.height)
    context.fillStyle = 'white'
    context.fillRect(0, 0, 192, 192)
    context.drawImage(
      image,
      (image.width - size) / 2,
      (image.height - size) / 2,
      size,
      size,
      0,
      0,
      192,
      192,
    )
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    image.close()
  }
}

function ProfileForm({
  profile,
  email,
  save,
  onSaved,
}: {
  profile: Profile
  email: string
  save: (p: Profile) => void
  onSaved: () => void
}) {
  const [draft, edit] = useState(profile)
  const photo = useRef<HTMLInputElement>(null)
  const { run, pending, error, clearError } = useAction()
  const [saved, mark] = useState(false)
  const [saving, setSaving] = useState(false)
  function change(p: Partial<Profile>) {
    clearError()
    mark(false)
    edit((previous) => ({ ...previous, ...p }))
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        run(async () => {
          setSaving(true)
          try {
            const {
              data: { session },
            } = await cloud!.auth.getSession()
            if (!session || session.user.email !== email)
              throw Error('Sign in again to save your profile.')
            const next = {
              ...draft,
              display_name: draft.display_name.trim(),
              bio: draft.bio.trim(),
              specialty: draft.specialty.trim(),
            }
            const { data, error } = await cloud!
              .from('slo_profiles')
              .upsert({ ...next, owner: session.user.id }, { onConflict: 'owner' })
              .select(profileFields)
              .single()
            if (error || !data) throw Error('Could not save your profile. Please try again.')
            save(data)
            edit(data)
            mark(true)
            // A late response must not dismiss another dialog or interrupt a feedback draft.
            if (form.isConnected && !form.closest('[hidden]')) onSaved()
          } finally {
            setSaving(false)
          }
        })
      }}
    >
      <div className="profile-photo">
        <Avatar profile={draft} email={email} />
        <input
          hidden
          ref={photo}
          aria-label="Profile photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) {
              mark(false)
              run(async () => change({ avatar: await thumbnail(file) }))
            }
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => photo.current?.click()}
        >
          {draft.avatar ? 'Change photo' : 'Upload photo'}
        </button>
        {draft.avatar && (
          <button
            type="button"
            className="text-link"
            disabled={pending}
            onClick={() => change({ avatar: null })}
          >
            Remove
          </button>
        )}
      </div>
      <label>
        Display name
        <input
          autoComplete="nickname"
          maxLength={64}
          placeholder={email.split('@')[0]}
          value={draft.display_name}
          disabled={pending}
          onChange={(e) => change({ display_name: e.target.value })}
        />
      </label>
      <label>
        What do you design?
        <input
          placeholder="Brand identities, websites, digital products"
          maxLength={160}
          value={draft.specialty}
          disabled={pending}
          onChange={(e) => change({ specialty: e.target.value })}
        />
      </label>
      <label>
        Bio
        <textarea
          rows={2}
          placeholder="A little about you"
          maxLength={280}
          value={draft.bio}
          disabled={pending}
          onChange={(e) => change({ bio: e.target.value })}
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : saved ? (
        <p role="status">Profile saved</p>
      ) : (
        <p className="helper">Your profile is private and stays out of design briefs.</p>
      )}
      <ActionButton disabled={pending || draft === profile}>
        {saving ? 'Saving…' : pending ? 'Preparing photo…' : 'Save profile'}
      </ActionButton>
    </form>
  )
}

function Feedback({ onDraft }: { onDraft: (dirty: boolean) => void }) {
  const [sent, thank] = useState(false)
  const { run, pending, error } = useAction()
  return (
    <form
      className="stack"
      onChange={() => thank(false)}
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)
        run(async () => {
          const message = String(data.get('message')).trim()
          if (!message) throw Error('Write a message first.')
          const { error } = await cloud!
            .from('slo_feedback')
            .insert({ category: data.get('category'), message })
          if (error) throw Error('Feedback could not be sent. Please try again.')
          form.reset()
          onDraft(false)
          thank(true)
        })
      }}
    >
      <label>
        Topic
        <select name="category" disabled={pending}>
          <option>General feedback</option>
          <option>Bug report</option>
          <option>Feature request</option>
        </select>
      </label>
      <label>
        Message
        <textarea
          name="message"
          onChange={(e) => onDraft(Boolean(e.currentTarget.value))}
          required
          maxLength={2000}
          rows={6}
          disabled={pending}
          placeholder="What could we improve?"
        />
      </label>
      <p className="helper">
        Your message goes to the Slopless team with your account ID. Please leave out sensitive
        details.
      </p>
      {error && <p role="alert">{error}</p>}
      {sent && <p role="status">Thanks for the feedback!</p>}
      <ActionButton disabled={pending}>{pending ? 'Sending…' : 'Send feedback'}</ActionButton>
    </form>
  )
}

function Access({ email, children }: { email: string; children: ReactNode }) {
  const { run, pending, error, clearError } = useAction()
  const [providers, setProviders] = useState<string[]>([])
  const [sent, setSent] = useState(false)
  const [deleting, confirm] = useState(false)
  const [phrase, type] = useState('')
  useEffect(() => {
    cloud!.auth.getSession().then(({ data }) => {
      const meta = data.session?.user.app_metadata
      setProviders(meta?.providers ?? [meta?.provider || 'email'])
    })
  }, [])
  return (
    <div className="stack">
      <div className="account-address">
        <strong>{email}</strong>
        <p className="helper">
          Sign-in method ·{' '}
          {providers
            .map((p) => (p === 'email' ? 'Email and password' : p[0].toUpperCase() + p.slice(1)))
            .join(', ')}
        </p>
      </div>
      {providers.includes('email') && (
        <button
          className="btn"
          disabled={pending || sent}
          onClick={() =>
            run(async () => {
              const { error } = await cloud!.auth.resetPasswordForEmail(email, {
                redirectTo: location.origin + '/',
              })
              if (error) throw Error('Could not send a password reset link. Please try again.')
              setSent(true)
            })
          }
        >
          Email password reset link
        </button>
      )}
      {sent && <p role="status">Check your email and open the link in this browser.</p>}
      {children}
      <button
        className="btn"
        disabled={pending}
        onClick={() =>
          run(async () => {
            if ((await cloud!.auth.signOut()).error)
              throw Error('Could not sign out. Please try again.')
          })
        }
      >
        <LogOut />
        Sign out
      </button>
      {!deleting ? (
        <button
          className="danger"
          disabled={pending}
          onClick={() => {
            clearError()
            confirm(true)
          }}
        >
          Delete account
        </button>
      ) : (
        <form
          className="stack account-delete"
          onSubmit={(e) => {
            e.preventDefault()
            if (phrase !== 'DELETE') return
            run(async () => {
              const { data } = await cloud!.auth.getSession()
              if (!data.session || data.session.user.email !== email)
                throw Error('Sign back in to confirm your account.')
              const response = await fetch('/api/account', {
                method: 'DELETE',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Slopless': '1',
                  Authorization: 'Bearer ' + data.session.access_token,
                },
                body: JSON.stringify({ email, confirm: phrase }),
              })
              if (!response.ok)
                throw Error(
                  (await response.json().catch(() => null))?.error ||
                    'Could not delete this account.',
                )
              try {
                localStorage.removeItem(gutDraftKey(email))
                localStorage.removeItem('slopless-gut-v1-' + email)
              } catch {
                /* Browser storage may be unavailable. */
              }
              await cloud!.auth.signOut({ scope: 'local' })
              location.replace('/')
            })
          }}
        >
          <p>
            This permanently deletes your profile, feedback, projects, images, Directions and saved
            Gut Check reactions. You must have signed in within the last 10 minutes.
          </p>
          <label>
            Type DELETE to confirm
            <input
              autoComplete="off"
              value={phrase}
              disabled={pending}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button
            className="btn"
            type="button"
            disabled={pending}
            onClick={() => {
              type('')
              confirm(false)
              clearError()
            }}
          >
            Keep account
          </button>
          <button className="btn danger-bg" disabled={pending || phrase !== 'DELETE'}>
            {pending ? 'Deleting…' : 'Permanently delete account'}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function AccountSettings({
  account,
  onSaved,
  email,
  children,
}: {
  account: ReturnType<typeof useProfile>
  onSaved: () => void
  email: string
  children: ReactNode
}) {
  const [section, show] = useState('Profile')
  const feedbackDraft = useRef(false)
  return (
    <div className="pad stack settings-body">
      <GooeyNav className="settings-tabs" label="Settings sections" active={section}>
        {['Profile', 'Account', 'Feedback'].map((label) => (
          <button key={label} aria-pressed={section === label} onClick={() => show(label)}>
            {label}
          </button>
        ))}
      </GooeyNav>
      <div hidden={section !== 'Profile'}>
        {account.profile ? (
          <ProfileForm
            profile={account.profile}
            email={email}
            save={account.setProfile}
            onSaved={() => {
              if (!feedbackDraft.current) onSaved()
            }}
          />
        ) : account.unavailable ? (
          <div className="stack">
            <p role="alert">Could not load your profile.</p>
            <button className="btn" onClick={account.retry}>
              Try again
            </button>
          </div>
        ) : (
          <p role="status">Loading profile…</p>
        )}
      </div>
      {section === 'Account' && <Access email={email}>{children}</Access>}
      <div hidden={section !== 'Feedback'}>
        <Feedback
          onDraft={(dirty) => {
            feedbackDraft.current = dirty
          }}
        />
      </div>
    </div>
  )
}
