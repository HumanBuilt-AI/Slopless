'use client'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Eye, EyeOff, RotateCcw, Square, X } from 'lucide-react'
import {
  historyLimit,
  messageLimit,
  type HelperMessage,
  type HelperRequest,
} from '@/lib/helper-chat'
import { authHeaders, message } from './client'
import { CopyButton } from './shared'
import type { Character, Mood } from './helper-scene'
import './helper.css'

// Named after the first helper, an owl. Renaming it would forget who chose to hide it.
const hiddenKey = 'slopless-owl-hidden'
// On a phone the full figure covers the library, so it starts tucked into its circle there.
// A choice the person makes on any screen size is kept and wins from then on.
const phone = '(max-width: 640px)'
// Set in account settings. It removes the helper altogether, unlike tucking it into its circle.
const offKey = 'slopless-helper-off'

export function useHelperShown() {
  const [shown, setShown] = useState(() => {
    try {
      return localStorage.getItem(offKey) !== 'yes'
    } catch {
      return true
    }
  })
  return [
    shown,
    (next: boolean) => {
      setShown(next)
      try {
        if (next) localStorage.removeItem(offKey)
        else localStorage.setItem(offKey, 'yes')
      } catch {
        // Storage can be blocked. The choice still applies until the page reloads.
      }
    },
  ] as const
}

export function HelperSwitch({
  shown,
  onChange,
}: {
  shown: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className="setting-row">
      <div>
        <strong id="helper-switch">Show the AI paintbrush</strong>
        <p className="helper" id="helper-switch-note">
          The helper in the corner that answers questions. Saved in this browser.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-labelledby="helper-switch"
        aria-describedby="helper-switch-note"
        onClick={() => onChange(!shown)}
      />
    </div>
  )
}

const starters: Record<string, string[]> = {
  directions: [
    'What is a Direction?',
    'What is Design memory for?',
    'How do I get better designs?',
  ],
  discover: ['How does Discover work?', 'What makes a good reference?', 'What is Gut Check?'],
  rules: [
    'What are design checks?',
    'Why is my review incomplete?',
    'How do I write a good brief?',
  ],
}
const fallbackStarters = [
  'Where should I start?',
  'What is an MCP server?',
  'How do I connect Claude Code?',
]

const links = /^(\/(docs|support|privacy)|https:\/\/modelcontextprotocol\.io(\/[\w./-]*)?)$/
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\))/g).map((part, i) => {
    if (/^`.+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>
    const link = part.match(/^\[(.+)\]\((.+)\)$/)
    if (!link) return <Fragment key={i}>{part}</Fragment>
    return links.test(link[2]) ? (
      <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">
        {link[1]}
      </a>
    ) : (
      <Fragment key={i}>{link[1]}</Fragment>
    )
  })
}

/** Renders the few marks the helper uses. Everything else stays plain text. */
export function Answer({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  text.split(/^```.*$/m).forEach((part, i) => {
    if (i % 2) {
      const command = part.trim()
      if (command)
        blocks.push(
          <div className="helper-command" key={'c' + i}>
            <code>{command}</code>
            <CopyButton value={command} label="Copy command" />
          </div>,
        )
      return
    }
    let items: { ordered: boolean; rows: string[] } | null = null
    let lines: string[] = []
    const flush = () => {
      const key = i + '-' + blocks.length
      if (lines.length) blocks.push(<p key={key}>{inline(lines.join(' '))}</p>)
      if (items) {
        const rows = items.rows.map((row, n) => <li key={n}>{inline(row)}</li>)
        blocks.push(items.ordered ? <ol key={key}>{rows}</ol> : <ul key={key}>{rows}</ul>)
      }
      lines = []
      items = null
    }
    for (const raw of part.split('\n')) {
      const line = raw.trim()
      const item = line.match(/^(?:([-*•])|\d+[.)])\s+(.*)$/)
      if (item) {
        const ordered = !item[1]
        if (!items || items.ordered !== ordered) {
          flush()
          items = { ordered, rows: [] }
        }
        items.rows.push(item[2])
      } else if (!line) {
        // Models often leave a blank line between list items.
        if (!items) flush()
      } else {
        if (items) flush()
        lines.push(line.replace(/^#+\s*/, ''))
      }
    }
    flush()
  })
  return <>{blocks}</>
}

function Figure({ mood, peek }: { mood: { name: Mood; at: number }; peek: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const figure = useRef<Character>(undefined)
  const latest = useRef(mood)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    latest.current = mood
    figure.current?.play(mood.name)
  }, [mood])
  useEffect(() => {
    const node = canvas.current!
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let active = true
    let running = false
    // Rest while nobody can see it move, or a sheet covers it.
    const run = () => {
      const next = !document.hidden && !still.matches && !document.querySelector('dialog[open]')
      if (!figure.current || next === running) return
      running = next
      figure.current.run(next)
    }
    const glance = (e: PointerEvent) => figure.current?.glance((e.clientX / innerWidth) * 2 - 1)
    // The picture is already on screen, so the model can wait until the page has settled.
    const load = setTimeout(async () => {
      if (still.matches) return
      try {
        const { createCharacter } = await import('./helper-scene')
        if (!active) return
        const made = await createCharacter(node, peek)
        if (!active) return made.dispose()
        figure.current = made
        made.play(latest.current.name)
        run()
        setReady(true)
      } catch {
        // The still picture remains when 3D is unavailable or too slow.
      }
    }, 600)
    const dialogs = new MutationObserver(run)
    dialogs.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] })
    document.addEventListener('visibilitychange', run)
    still.addEventListener('change', run)
    window.addEventListener('pointermove', glance, { passive: true })
    return () => {
      active = false
      clearTimeout(load)
      dialogs.disconnect()
      document.removeEventListener('visibilitychange', run)
      still.removeEventListener('change', run)
      window.removeEventListener('pointermove', glance)
      figure.current?.dispose()
      figure.current = undefined
    }
  }, [peek])
  return (
    <span
      className={peek ? 'helper-figure helper-peek' : 'helper-figure'}
      data-ready={ready || undefined}
      aria-hidden="true"
    >
      {peek ? (
        <img src="/paintbrush/head.webp" alt="" width={345} height={384} />
      ) : (
        <img src="/paintbrush/paintbrush.webp" alt="" width={432} height={720} />
      )}
      <canvas ref={canvas} />
    </span>
  )
}

export function Helper({ view, ai }: { view: NonNullable<HelperRequest['view']>; ai: boolean }) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(() => {
    const saved = localStorage.getItem(hiddenKey)
    return saved ? saved === 'yes' : matchMedia(phone).matches
  })
  const [mood, setMood] = useState<{ name: Mood; at: number }>({ name: 'Idle', at: 0 })
  const [chat, setChat] = useState<HelperMessage[]>([])
  const [draft, setDraft] = useState('')
  const [partial, setPartial] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController>(undefined)
  const feel = (name: Mood) => setMood({ name, at: Date.now() })

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  useEffect(() => {
    const node = log.current
    if (node) node.scrollTop = node.scrollHeight
  }, [chat, partial, pending, error])

  function toggle() {
    if (!open) feel('Greet')
    setOpen(!open)
  }
  function close() {
    setOpen(false)
    launcher.current?.focus()
  }
  function tuck(next: boolean) {
    setHidden(next)
    localStorage.setItem(hiddenKey, next ? 'yes' : 'no')
  }
  function reset() {
    request.current?.abort()
    setChat([])
    setError('')
    setPartial('')
    input.current?.focus()
  }

  async function ask(question: string, history = chat) {
    const text = question.trim()
    if (!text || pending) return
    const next: HelperMessage[] = [...history, { role: 'user', text }]
    setChat(next)
    setDraft('')
    setError('')
    setPartial('')
    setPending(true)
    const grateful = /\bthank(s| you)\b/i.test(text)
    feel(grateful ? 'Celebrate' : 'Think')
    const control = new AbortController()
    request.current = control
    let answer = ''
    let failed = ''
    try {
      const res = await fetch('/api/helper', {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        signal: control.signal,
        body: JSON.stringify({
          messages: next.slice(-historyLimit),
          answered: next.filter((m) => m.role === 'helper').length,
          view,
        } satisfies HelperRequest),
      })
      if (!res.ok || !res.body)
        throw Error(
          (await res.json().catch(() => null))?.error || 'I couldn’t answer that. Please retry.',
        )
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (!answer && !grateful) feel('Talk')
        answer += value
        setPartial(answer)
      }
    } catch (e) {
      if (!control.signal.aborted) failed = message(e)
    }
    // Starting over replaces this request, so its answer no longer belongs in the chat.
    if (request.current !== control) return
    request.current = undefined
    setPending(false)
    setPartial('')
    const reply = answer.trim().slice(0, 6000)
    if (reply) setChat([...next, { role: 'helper', text: reply }])
    else if (failed) {
      setChat(history)
      setDraft(text)
    } else setChat(history)
    if (failed) setError(answer ? 'The answer was cut short. Ask again to retry.' : failed)
    window.setTimeout(
      () => setMood((m) => (m.name === 'Greet' ? m : { name: 'Idle', at: Date.now() })),
      900,
    )
  }

  return (
    <div className="helper-corner" role="complementary" aria-label="Slopless helper">
      {open && (
        <section
          id="helper-chat"
          className="helper-chat"
          role="dialog"
          aria-label="Ask the paintbrush"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            close()
          }}
        >
          <header>
            <h2>Ask the paintbrush</h2>
            {chat.length > 0 && (
              <button
                className="icon"
                aria-label="Start a new chat"
                title="New chat"
                onClick={reset}
              >
                <RotateCcw />
              </button>
            )}
            <button
              className="icon"
              aria-label={hidden ? 'Show the paintbrush' : 'Hide the paintbrush'}
              title={hidden ? 'Show the paintbrush' : 'Hide the paintbrush'}
              onClick={() => tuck(!hidden)}
            >
              {hidden ? <Eye /> : <EyeOff />}
            </button>
            <button className="icon" aria-label="Close chat" title="Close" onClick={close}>
              <X />
            </button>
          </header>
          <div className="helper-log" ref={log} role="log" aria-live="polite" aria-busy={pending}>
            <div className="helper-says">
              <p>
                Hi there! I know my way around Slopless, and a fair bit about MCP servers and coding
                agents. What are you making?
              </p>
            </div>
            {!chat.length && (
              <div className="helper-starters">
                {(starters[view] ?? fallbackStarters).map((s) => (
                  <button key={s} onClick={() => ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {chat.map((m, i) => (
              <div key={i} className={m.role === 'helper' ? 'helper-says' : 'you-say'}>
                <span className="sr-only">{m.role === 'helper' ? 'Paintbrush: ' : 'You: '}</span>
                {m.role === 'helper' ? <Answer text={m.text} /> : <p>{m.text}</p>}
              </div>
            ))}
            {partial ? (
              <div className="helper-says" aria-hidden="true">
                <Answer text={partial} />
              </div>
            ) : (
              pending && (
                <p className="helper-thinking" role="status">
                  Thinking<i>.</i>
                  <i>.</i>
                  <i>.</i>
                </p>
              )
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask(draft)
            }}
          >
            <textarea
              ref={input}
              rows={1}
              aria-label="Your question"
              placeholder="Ask about Slopless or MCP"
              maxLength={messageLimit}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  ask(draft)
                }
              }}
            />
            {pending ? (
              <button
                type="button"
                className="icon"
                aria-label="Stop answering"
                onClick={() => request.current?.abort()}
              >
                <Square />
              </button>
            ) : (
              <button className="icon" aria-label="Send" disabled={!draft.trim()}>
                <ArrowUp />
              </button>
            )}
          </form>
          <p className="helper-note">
            {ai
              ? 'Questions are sent to OpenAI. The paintbrush can’t see your library and can be wrong.'
              : 'Answers come from the Slopless guide. The paintbrush can’t see your library.'}
          </p>
        </section>
      )}
      <button
        ref={launcher}
        className={hidden ? 'helper-launcher tucked' : 'helper-launcher'}
        aria-label={open ? 'Close the chat' : 'Ask the paintbrush'}
        title={open ? undefined : 'Ask the paintbrush'}
        aria-expanded={open}
        aria-controls={open ? 'helper-chat' : undefined}
        onClick={toggle}
        onPointerEnter={(e) => {
          if (hidden && !open && !pending && e.pointerType === 'mouse') feel('Greet')
        }}
      >
        <Figure key={hidden ? 'peek' : 'full'} mood={mood} peek={hidden} />
        {hidden && (
          <span className="helper-ask" aria-hidden="true">
            ?
          </span>
        )}
      </button>
    </div>
  )
}
