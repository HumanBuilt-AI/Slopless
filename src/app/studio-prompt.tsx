import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowUp, MessageSquareText } from 'lucide-react'
import { editContext, editLayout, editPlan, interpret } from '@/lib/studio-edits'
import type { Layout } from '@/lib/studio'
import { authHeaders, message } from './client'

type Props = {
  doc: Layout
  index: number
  selected: number
  canvas: RefObject<HTMLCanvasElement | null>
  preview?: Layout
  show: (v?: Layout) => void
  apply: (doc: Layout, selected: number) => void
}
function thumbnail(canvas: HTMLCanvasElement) {
  const scale = Math.min(1, 512 / Math.max(canvas.width, canvas.height))
  const c = document.createElement('canvas')
  c.width = Math.round(canvas.width * scale)
  c.height = Math.round(canvas.height * scale)
  c.getContext('2d')!.drawImage(canvas, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.84).split(',')[1]
}

export function StudioPrompt({ doc, index, selected, canvas, preview, show, apply }: Props) {
  const [prompt, write] = useState(''),
    [ai, useAI] = useState(false),
    [all, scope] = useState(false)
  const [note, tell] = useState(''),
    [waiting, wait] = useState(false)
  const [history, record] = useState<string[]>([])
  const [target, focus] = useState(selected)
  const pending = useRef<AbortController | null>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(
    () => () => {
      pending.current?.abort()
    },
    [doc, index, selected],
  )
  useEffect(() => {
    wait(false)
    tell('')
  }, [doc, index, selected])
  async function submit() {
    const question = prompt.trim()
    if (!question || waiting || preview) return
    const run = new AbortController()
    pending.current = run
    tell('')
    wait(true)
    try {
      let edits,
        description = ''
      if (ai) {
        if (!canvas.current) throw Error('Open the canvas first.')
        const context = editContext(doc, index, selected, question, history, all)
        const jpeg = thumbnail(canvas.current)
        const response = await fetch('/api/studio-edit', {
          method: 'POST',
          headers: await authHeaders({ 'Content-Type': 'application/json' }),
          signal: run.signal,
          body: JSON.stringify({ ...context, preview: jpeg }),
        })
        const body = await response.json()
        if (run.signal.aborted) return
        if (!response.ok) throw Error(body.error || 'AI editing is unavailable.')
        description = body.message
        if (!body.edits?.length) {
          tell(description || 'Try naming a specific line.')
          return
        }
        edits = editPlan.parse(body.edits)
      } else edits = interpret(question, doc, index, selected)
      const next = editLayout(doc, index, all, edits)
      const copy = edits.some((e) => e.property === 'copy')
      const names = [...new Set(edits.map((e) => (e.layer ? 'line ' + e.layer : 'logo')))].join(
        ', ',
      )
      const summary = description || 'Previewing ' + names + '.'
      tell(
        summary +
          (copy && doc.boards.length > 1 ? ' Text changes affect every poster.' : '') +
          (all ? ' Formatting applies to all posters.' : ''),
      )
      focus(edits.at(-1)!.layer)
      show(next)
    } catch (e) {
      if (!run.signal.aborted)
        tell(
          e instanceof Error && e.name === 'ZodError'
            ? 'Try a shorter request with a specific line, size or color.'
            : message(e),
        )
    } finally {
      if (!run.signal.aborted) wait(false)
    }
  }
  function cancel() {
    pending.current?.abort()
    wait(false)
    show()
    tell('')
    requestAnimationFrame(() => field.current?.focus())
  }
  return (
    <div
      className="ssPrompt"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && (preview || waiting)) {
          e.preventDefault()
          e.stopPropagation()
          cancel()
        }
      }}
    >
      <div className="ssPromptBar">
        <MessageSquareText aria-hidden="true" size={18} />
        <input
          aria-label="Edit with words"
          ref={field}
          maxLength={600}
          value={prompt}
          placeholder={'Make ' + (selected ? 'line ' + selected : 'the logo') + ' bigger…'}
          readOnly={!!preview || waiting}
          onChange={(e) => {
            write(e.target.value)
            tell('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!preview) void submit()
            }
          }}
        />
        {preview ? (
          <>
            <button type="button" onClick={cancel}>
              Cancel
            </button>
            <button
              className="ssSend"
              type="button"
              onClick={() => {
                record([...history.slice(-2), prompt])
                apply(preview, target)
                show()
                write('')
                requestAnimationFrame(() => field.current?.focus())
              }}
            >
              Apply edit
            </button>
          </>
        ) : waiting ? (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        ) : (
          <button type="button" className="ssSend" disabled={!prompt.trim()} onClick={submit}>
            Preview <ArrowUp size={15} />
          </button>
        )}
      </div>
      <div className="ssPromptMeta">
        {doc.boards.length > 1 && (
          <select
            aria-label="Edit scope"
            disabled={!!preview || waiting}
            value={all ? 'all' : 'one'}
            onChange={(e) => scope(e.target.value === 'all')}
          >
            <option value="one">This poster</option>
            <option value="all">All {doc.boards.length} posters</option>
          </select>
        )}
        <label>
          <input
            type="checkbox"
            checked={ai}
            disabled={!!preview || waiting}
            onChange={(e) => {
              useAI(e.target.checked)
              tell('')
            }}
          />{' '}
          Use AI
        </label>
        <span role="status">
          {waiting
            ? 'Preparing preview…'
            : note ||
              (ai
                ? 'Preview sends this poster image, layer text and recent requests to OpenAI.'
                : 'Local edits · Try “Move the offer up 3%”')}
        </span>
      </div>
    </div>
  )
}
