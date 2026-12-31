import { StudioPrompt } from './studio-prompt'
import { review } from './studio-review'
import { Art } from './creative-history'
import { smaller } from './clip'
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Portable } from '@/lib/portable'
import type { Files } from '@/lib/brief-files'
import type { HistoryEntry, Session } from '@/lib/creative-history'
import { layout, start, originalAssets, lineAt, type Layout, type Board } from '@/lib/studio'
import { api, message } from './client'
import { revisions } from './studio-store'
import { artKey, decode, paint, historyImage, type Pictures } from './studio-render'
import './studio.css'

type Props = { brief: Portable; files: Files; briefId?: string; close: () => void }
type Store = Awaited<ReturnType<typeof revisions>>
export default function Studio(props: Props) {
  return createPortal(<Editor {...props} />, document.body)
}
function Editor({ brief, files, briefId, close }: Props) {
  const modal = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [doc, set] = useState(() => {
      const initial = start(brief, files)
      if (brief.studio) return initial
      const ctx = document.createElement('canvas').getContext('2d')!
      for (const board of initial.boards)
        board.lines.forEach((l, i) => {
          ctx.font = '800 ' + l.size + 'px ' + l.font
          const width = ctx.measureText(initial.copy[i]).width
          const space = board.width * (board.logo && i === 0 ? 0.65 : 0.88)
          if (width > space) l.size = Math.max(1, Math.floor((l.size * space) / width))
        })
      return initial
    }),
    [index, select] = useState(0),
    [layer, pick] = useState(0)
  const [preview, propose] = useState<Layout>()
  const [compare, toggle] = useState(false)
  const [pictures, show] = useState<Pictures>(new Map()),
    [warning, warn] = useState(''),
    [error, fail] = useState('')
  const [store, connect] = useState<Store>(),
    [ready, enable] = useState(false),
    [saving, busy] = useState(false),
    [dirty, mark] = useState(false)
  const [refreshId, refresh] = useState(0)
  const [sessions, list] = useState<HistoryEntry[]>([]),
    [offset, page] = useState(0),
    [session, open] = useState<Session>(),
    [historyError, report] = useState('')
  const [past, remember] = useState<Layout[]>([]),
    [future, redo] = useState<Layout[]>([])
  const boxes = useRef<ReturnType<typeof paint>['boxes']>([]),
    drag = useRef<{ x: number; y: number; doc: Layout; id: number } | undefined>(undefined)
  const assets = originalAssets(brief, files)
  const b = doc.boards[index],
    line = b.lines[layer],
    item = line ?? b.mark
  const latest = store?.latest ?? store?.list.length ?? 0
  const [reportCard, showReport] = useState<{
    result: NonNullable<ReturnType<typeof review>>
    copy: string[]
  }>()
  const checked = useRef(false)
  const result = reportCard?.copy === doc.copy ? reportCard.result : undefined
  const applied = !!result && result.proposal === b
  const visible = !preview && result && (result.original === b || applied) ? result : undefined
  function evaluate(auto = false) {
    try {
      const report = review(b, doc.copy, pictures)
      if (!report) {
        if (!auto) fail('Load the background and logo before reviewing.')
        return
      }
      checked.current = true
      showReport({ result: report, copy: doc.copy })
      if (auto && report.proposal) {
        remember([doc])
        set({ ...doc, boards: [report.proposal] })
      }
    } catch {
      checked.current = true
      fail('Layout review unavailable. You can still edit the poster.')
    }
  }
  // Only a fresh, generated single-board seed can be refined automatically.
  // Never replace a saved revision, a restored layout or a manual edit.
  useLayoutEffect(() => {
    if (
      ready &&
      !checked.current &&
      !dirty &&
      !latest &&
      !error &&
      !past.length &&
      !future.length &&
      brief.studio?.reviewOnOpen &&
      doc.boards.length === 1 &&
      (!briefId || store)
    )
      evaluate(true)
  }, [ready, pictures, dirty, latest, error, brief, doc, past, future, store, briefId])
  function exit() {
    if (!saving && (!dirty || window.confirm('Close Studio and discard unsaved edits?'))) close()
  }
  useEffect(() => {
    const d = modal.current!
    d.showModal()
    let active = true
    async function init() {
      // Canvas does not wait for web fonts. Repaint only after the face is ready.
      try {
        const faces = await document.fonts.load('100px "Bricolage Poster"')
        if (!faces.length) throw Error()
      } catch {
        if (active)
          fail('Bricolage Poster could not load. Reload before exporting designs that use it.')
      }
      const imgs: Pictures = new Map()
      for (const a of originalAssets(brief, files)) {
        const type =
          a.original === 'svg'
            ? 'image/svg+xml'
            : a.original === 'jpg'
              ? 'image/jpeg'
              : 'image/' + a.original
        try {
          imgs.set(a.id, await decode(new Blob([new Uint8Array(files.get(a.id)!.file!)], { type })))
        } catch {
          /* The canvas reports missing originals. */
        }
      }
      if (!active) return
      show((old) => new Map([...old, ...imgs]))
      try {
        if (briefId) {
          const s = await revisions(briefId)
          if (active) {
            connect(s)
            const last = s.list.at(-1)
            if (last) set(last)
          }
        }
      } catch (e) {
        if (active) fail(message(e))
      }
      if (active) enable(true)
    }
    init()
    return () => {
      active = false
      d.close()
    }
  }, [brief, files, briefId])
  const needed = JSON.stringify(doc.boards.map((x) => x.art).filter((a) => a?.kind === 'history'))
  useEffect(() => {
    let active = true
    async function load() {
      const arts: Board['art'][] = JSON.parse(needed)
      for (const art of arts) {
        if (!active || art?.kind !== 'history') continue
        const key = 'session:' + art.id + ':' + art.attempt
        try {
          const img = await decode(await historyImage(brief.project, art.id, art.attempt))
          if (active) show((old) => new Map(old).set(key, img))
        } catch (e) {
          if (active) fail(message(e))
        }
      }
    }
    load()
    return () => {
      active = false
    }
  }, [needed, brief.project])
  useEffect(() => {
    if (!ready || compare || !canvas.current) return
    const result = paint(
      canvas.current,
      preview?.boards[index] ?? b,
      preview?.copy ?? doc.copy,
      pictures,
    )
    boxes.current = result.boxes
    if (preview) {
      const check = review(preview.boards[index], preview.copy, pictures)
      warn(check?.issues.join(' ') || result.warning)
    } else warn(result.warning)
  }, [ready, b, doc.copy, pictures, compare, preview, index])
  useEffect(() => {
    if (!brief.project) return
    let active = true
    api({ action: 'list', offset }, '?history')
      .then((rows) => {
        if (active) {
          list(rows)
          report('')
        }
      })
      .catch((e) => {
        if (active) report(message(e))
      })
    return () => {
      active = false
    }
  }, [offset, brief.project, refreshId])
  useEffect(() => {
    if (!dirty) return
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  function change(fn: (a: Board, d: Layout) => void) {
    const next = structuredClone(doc)
    fn(next.boards[index], next)
    remember([...past.slice(-39), doc])
    redo([])
    set(next)
    mark(true)
  }
  function restore(next: Layout) {
    set(next)
    const restored = Math.min(index, next.boards.length - 1)
    select(restored)
    pick(layer === -1 && !next.boards[restored].logo ? 0 : Math.min(layer, next.copy.length - 1))
    mark(true)
  }
  async function save() {
    if (!store) return
    busy(true)
    fail('')
    try {
      const body = layout.parse(doc)
      await store.append(body, latest + 1)
      connect({ ...store, latest: latest + 1, list: [...store.list, body].slice(-20) })
      mark(false)
    } catch (e) {
      fail(message(e))
    } finally {
      busy(false)
    }
  }
  async function output(mode: 'png' | 'all' | 'pdf') {
    busy(true)
    fail('')
    try {
      const boards = mode === 'png' ? [b] : doc.boards
      const entries: Record<string, Uint8Array> = {}
      const pdf = mode === 'pdf' ? await (await import('pdf-lib')).PDFDocument.create() : null
      for (const [n, a] of boards.entries()) {
        const c = document.createElement('canvas')
        const check = paint(c, a, doc.copy, pictures)
        if (check.warning.includes('unavailable'))
          throw Error('Restore or remove missing artwork before exporting poster ' + (n + 1) + '.')
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((v) => (v ? resolve(v) : reject(Error('Could not export this canvas.')))),
        )
        const png = new Uint8Array(await blob.arrayBuffer())
        if (pdf) {
          const img = await pdf.embedPng(png)
          pdf
            .addPage([a.width, a.height])
            .drawImage(img, { x: 0, y: 0, width: a.width, height: a.height })
        } else entries['poster-' + (n + 1) + '.png'] = png
      }
      const bytes = pdf
        ? await pdf.save()
        : mode === 'png'
          ? Object.values(entries)[0]
          : (await import('fflate')).zipSync(entries, { level: 0 })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], {
          type: pdf ? 'application/pdf' : mode === 'png' ? 'image/png' : 'application/zip',
        }),
      )
      a.download =
        (brief.project || 'Studio') +
        (mode === 'png' ? '-' + (index + 1) + '.png' : pdf ? '.pdf' : '.zip')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch (e) {
      fail(message(e))
    } finally {
      busy(false)
    }
  }
  function number(
    label: string,
    value: number,
    apply: (a: Board, v: number) => void,
    min = -200,
    max = 300,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step="any"
          key={index + '-' + layer + '-' + label + '-' + value}
          defaultValue={value}
          onBlur={(e) => {
            const v = Math.min(max, Math.max(min, e.target.valueAsNumber))
            if (Number.isFinite(v) && v !== value) change((a) => apply(a, v))
            else e.target.value = String(value)
          }}
        />
      </label>
    )
  }
  async function upload(file: File) {
    busy(true)
    fail('')
    try {
      const data = new FormData()
      data.set('image', await smaller(file))
      data.set(
        'piece',
        JSON.stringify({
          task: file.name.slice(0, 120),
          project: brief.project,
          note: 'Studio background',
        }),
      )
      const { id } = await api(data, '?history')
      change((a) => (a.art = { kind: 'history', id, attempt: 1 }))
      page(0)
      refresh((n) => n + 1)
    } catch (e) {
      fail(message(e))
    } finally {
      busy(false)
    }
  }
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return [(e.clientX - r.x) / r.width, (e.clientY - r.y) / r.height]
  }
  return (
    <dialog
      className="sloStudio"
      aria-label="Slopless Studio"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (preview) propose(undefined)
        else exit()
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ssTop">
        <strong>Studio / {brief.project || 'General'}</strong>
        <span role="status">
          {!ready
            ? 'Opening…'
            : store
              ? store.mode + ' · v' + latest + (dirty ? ' · Edited' : '')
              : 'Export only'}
        </span>
        <button disabled={saving || !store || !!preview} onClick={save}>
          Save revision
        </button>
        <button disabled={saving} onClick={exit}>
          Close
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {ready && (
        <fieldset disabled={saving} className="ssGrid">
          <div className="ssSide" inert={!!preview}>
            <h3>Posters</h3>
            {b.art && (
              <label>
                {b.shadeEdge === 'bottom' ? 'Bottom' : 'Top'} shade · {b.shade ?? 0}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={b.shade ?? 0}
                  onChange={(e) => change((a) => (a.shade = Number(e.target.value)))}
                />
              </label>
            )}
            {!b.art && (
              <p>
                Choose artwork from Creative History or upload a background. Reference images stay
                separate.
              </p>
            )}
            {doc.boards.map((a, n) => (
              <button
                key={n}
                aria-pressed={index === n}
                onClick={() => {
                  select(n)
                  pick(0)
                  toggle(false)
                }}
              >
                {a.title && <strong style={{ display: 'block' }}>{a.title}</strong>}
                {n + 1} · {a.width} × {a.height}
              </button>
            ))}
            <button
              disabled={doc.boards.length >= 12}
              onClick={() => {
                change((a, d) => d.boards.push(structuredClone(a)))
                select(doc.boards.length)
              }}
            >
              + Duplicate
            </button>
            {doc.boards.length > 1 && (
              <button
                onClick={() => {
                  change((_, d) => d.boards.splice(index, 1))
                  select(0)
                }}
              >
                Remove poster
              </button>
            )}
            <h3>Background</h3>
            {brief.project && (
              <label className="ssUpload">
                Upload artwork
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) upload(f)
                  }}
                />
                <small>Saved to Creative History</small>
              </label>
            )}
            <select
              aria-label="Background"
              value={artKey(b) ?? ''}
              onChange={(e) =>
                change((a) => {
                  a.art = e.target.value ? { kind: 'asset', id: e.target.value } : null
                })
              }
            >
              <option value="">Solid color</option>
              {b.art?.kind === 'history' && (
                <option disabled value={artKey(b)}>
                  History · {b.art.attempt}
                </option>
              )}
              {assets
                .filter((a) => a.role === 'Required image')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
            </select>
            {!b.art && (
              <input
                type="color"
                aria-label="Paper"
                value={b.paper}
                onChange={(e) => change((a) => (a.paper = e.target.value))}
              />
            )}
            <label>
              Logo
              <select
                value={b.logo}
                onChange={(e) => {
                  change((a) => (a.logo = e.target.value))
                  pick(e.target.value ? -1 : 0)
                }}
              >
                <option value="">No logo</option>
                {assets
                  .filter((a) => a.role === 'Official logo')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </label>
            {brief.project && (
              <details open>
                <summary>Creative History</summary>
                {historyError ||
                  sessions
                    .slice(0, 20)
                    .filter((s) => s.project === brief.project && s.cover)
                    .map((s) => (
                      <button
                        key={s.id}
                        onClick={async () => {
                          try {
                            const next: Session = await api(
                              { action: 'open', id: s.id },
                              '?history',
                            )
                            if (next.project === brief.project) open(next)
                          } catch (e) {
                            fail(message(e))
                          }
                        }}
                      >
                        <Art id={s.id} n={s.cover!} title={s.task} />
                        {s.task.slice(0, 65)}
                      </button>
                    ))}
                {!sessions.slice(0, 20).some((s) => s.project === brief.project && s.cover) && (
                  <p>No project artwork on this page.</p>
                )}
                {offset > 0 && <button onClick={() => page(offset - 20)}>Newer</button>}
                {sessions.length > 20 && <button onClick={() => page(offset + 20)}>Older</button>}
                {session && (
                  <>
                    <p>{session.task}</p>
                    {session.events.map(
                      (e) =>
                        e.kind === 'image' && (
                          <button
                            key={e.attempt}
                            onClick={() =>
                              change(
                                (a) =>
                                  (a.art = { kind: 'history', id: session.id, attempt: e.attempt }),
                              )
                            }
                          >
                            <Art id={session.id} n={e.attempt} title={session.task} />
                            Use attempt {e.attempt}
                          </button>
                        ),
                    )}
                  </>
                )}
              </details>
            )}
            <details>
              <summary>Brief &amp; guidelines</summary>
              {brief.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
              <p>{brief.text}</p>
              <p>{brief.guidelines}</p>
              {brief.assets.map((a) => (
                <p key={a.id}>
                  {a.title} · {a.role}
                  {!pictures.has(a.id) && ' · Reference or unavailable'}
                </p>
              ))}
            </details>
          </div>
          <div className="ssWork">
            <div inert={!!preview}>
              <button
                disabled={!past.length}
                onClick={() => {
                  redo([...future, doc])
                  restore(past.at(-1)!)
                  remember(past.slice(0, -1))
                }}
              >
                Undo
              </button>
              <button
                disabled={!future.length}
                onClick={() => {
                  remember([...past, doc])
                  restore(future.at(-1)!)
                  redo(future.slice(0, -1))
                }}
              >
                Redo
              </button>
              <button aria-pressed={compare} onClick={() => toggle(!compare)}>
                {compare ? 'Canvas' : 'Compare'}
              </button>
              <button onClick={() => output('png')}>PNG</button>
              <button onClick={() => output('all')}>All PNGs</button>
              <button onClick={() => output('pdf')}>PDF</button>
            </div>
            {compare ? (
              <div className="ssCompare">
                {doc.boards.map((a, n) => (
                  <button
                    key={n}
                    onClick={() => {
                      select(n)
                      pick(0)
                      toggle(false)
                    }}
                  >
                    <canvas
                      ref={(c) => {
                        if (c) {
                          const off = document.createElement('canvas')
                          paint(off, a, doc.copy, pictures)
                          c.width = 420
                          c.height = Math.min(900, Math.round((420 * a.height) / a.width))
                          const k = Math.min(c.width / off.width, c.height / off.height)
                          c.getContext('2d')!.drawImage(
                            off,
                            (c.width - k * off.width) / 2,
                            0,
                            k * off.width,
                            k * off.height,
                          )
                          off.width = 0
                        }
                      }}
                    />
                    {a.title || 'Poster ' + (n + 1)}
                  </button>
                ))}
              </div>
            ) : (
              <div className="ssStage">
                <canvas
                  ref={canvas}
                  aria-label="Editable poster"
                  style={{ width: 'min(100cqw, ' + (100 * b.width) / b.height + 'cqh)' }}
                  onPointerDown={(e) => {
                    const [x, y] = point(e),
                      box = boxes.current
                        .slice()
                        .reverse()
                        .find(
                          (r) =>
                            r.x <= x * b.width &&
                            r.r >= x * b.width &&
                            r.y <= y * b.height &&
                            r.bottom >= y * b.height,
                        )
                    if (!box || saving || preview) return
                    e.currentTarget.setPointerCapture(e.pointerId)
                    pick(box.index)
                    drag.current = { x, y, doc, id: box.index }
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current
                    if (!d) return
                    const [x, y] = point(e),
                      next = structuredClone(d.doc),
                      a = next.boards[index],
                      l = a.lines[d.id] ?? a.mark
                    l.x = Math.round((l.x + 100 * (x - d.x)) * 100) / 100
                    l.y = Math.round((l.y + 100 * (y - d.y)) * 100) / 100
                    set(next)
                    mark(true)
                  }}
                  onLostPointerCapture={() => {
                    if (drag.current && doc !== drag.current.doc) {
                      remember([...past.slice(-39), drag.current.doc])
                      redo([])
                    }
                    drag.current = undefined
                  }}
                />
              </div>
            )}
            <div className="ssFooter">
              <small role="status">
                {compare
                  ? 'Select a poster to edit its layers.'
                  : warning ||
                    (preview
                      ? 'Preview · Apply to keep these changes.'
                      : 'Drag a line or logo to position it.')}
              </small>
              {!compare && (
                <StudioPrompt
                  key={index}
                  doc={doc}
                  index={index}
                  selected={layer + 1}
                  canvas={canvas}
                  preview={preview}
                  show={propose}
                  apply={(next, target) => {
                    change((_, d) => Object.assign(d, next))
                    pick(target - 1)
                  }}
                />
              )}
            </div>
          </div>
          <div className="ssSide" inert={!!preview}>
            <section className="ssReview" aria-label="Layout review">
              <button type="button" onClick={() => evaluate()} disabled={compare}>
                Review layout
              </button>
              {visible && (
                <div aria-live="polite">
                  <strong>
                    {applied
                      ? 'Layout refined'
                      : visible.issues.length
                        ? 'Review notes'
                        : 'Layout checked'}
                  </strong>
                  {!visible.issues.length && <p>No clipping, overlap or low contrast detected.</p>}
                  {visible.issues.map((item) => (
                    <p key={item}>
                      {applied && !visible.remaining.includes(item) ? 'Fixed · ' : ''}
                      {item}
                    </p>
                  ))}
                  {visible.proposal && (
                    <button
                      type="button"
                      onClick={() => {
                        const boards = doc.boards.slice()
                        boards[index] = applied ? visible.original : visible.proposal!
                        remember([...past.slice(-39), doc])
                        redo([])
                        set({ ...doc, boards })
                        mark(true)
                      }}
                    >
                      {applied ? 'Restore original' : 'Apply refinement'}
                    </button>
                  )}
                </div>
              )}
            </section>
            <h3>Shared copy</h3>
            <p>Press Enter to split a line.</p>
            {doc.copy.map((t, k) => (
              <textarea
                key={k}
                rows={Math.min(6, Math.max(1, Math.ceil(t.length / 24)))}
                aria-label={'Line ' + (k + 1)}
                placeholder={'Line ' + (k + 1)}
                maxLength={1500}
                value={t}
                onFocus={() => pick(k)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  if (doc.copy.length >= 24) return
                  const at = e.currentTarget.selectionStart
                  change((_, d) => {
                    d.copy.splice(k, 1, t.slice(0, at).trimEnd(), t.slice(at).trimStart())
                    for (const board of d.boards) {
                      const l = board.lines[k]
                      const step = (110 * l.size) / board.height
                      for (const other of board.lines.slice(k + 1))
                        if (other.y > l.y) other.y = Math.min(100, other.y + step)
                      board.lines.splice(k + 1, 0, {
                        ...l,
                        x: l.inlineGap === undefined ? l.x : 6,
                        inlineGap: undefined,
                        y: Math.min(98, l.y + step),
                      })
                    }
                  })
                  pick(k + 1)
                  requestAnimationFrame(() => {
                    const next = modal.current?.querySelectorAll('textarea')[k + 1]
                    next?.focus()
                    next?.setSelectionRange(0, 0)
                  })
                }}
                onChange={(e) =>
                  change((_, d) => (d.copy[k] = e.target.value.replace(/[\r\n]+/g, ' ')))
                }
              />
            ))}
            <button
              disabled={doc.copy.length >= 24}
              onClick={() => {
                change((_, d) => {
                  d.copy.push('')
                  d.boards.forEach((a) =>
                    a.lines.push(lineAt(d.copy.length - 1, a.width, a.height)),
                  )
                })
                pick(doc.copy.length)
              }}
            >
              + Add line
            </button>
            {line && doc.copy.length > 1 && (
              <button
                onClick={() => {
                  change((_, d) => {
                    d.copy.splice(layer, 1)
                    d.boards.forEach((a) => {
                      const removed = a.lines.splice(layer, 1)[0]
                      const next = a.lines[layer]
                      if (next?.inlineGap !== undefined && removed.inlineGap === undefined) {
                        next.x = removed.x
                        delete next.inlineGap
                      }
                    })
                  })
                  pick(0)
                }}
              >
                Remove line {layer + 1}
              </button>
            )}
            <h3>Poster {index + 1}</h3>
            <select aria-label="Layer" value={layer} onChange={(e) => pick(+e.target.value)}>
              {doc.copy.map((t, k) => (
                <option key={k} value={k}>
                  {t || 'Line ' + (k + 1)}
                </option>
              ))}
              {b.logo && <option value={-1}>Logo</option>}
            </select>
            {line && (
              <>
                <select
                  aria-label="Font"
                  value={line.font}
                  onChange={(e) =>
                    change((a) => (a.lines[layer].font = e.target.value as typeof line.font))
                  }
                >
                  {['system-ui', 'Bricolage Poster', 'Arial', 'Georgia', 'Impact', 'monospace'].map(
                    (f) => (
                      <option key={f}>{f}</option>
                    ),
                  )}
                </select>
                <input
                  type="color"
                  aria-label="Text color"
                  value={line.color}
                  onChange={(e) => change((a) => (a.lines[layer].color = e.target.value))}
                />
                {[...new Set(brief.guidelines.match(/#[a-f0-9]{6}\b/gi))].map((c) => (
                  <button
                    key={c}
                    style={{ borderLeft: '14px solid ' + c }}
                    onClick={() => change((a) => (a.lines[layer].color = c))}
                  >
                    {c}
                  </button>
                ))}
                {number(
                  'Tracking',
                  line.tracking,
                  (a, v) => (a.lines[layer].tracking = v),
                  -100,
                  500,
                )}
                <button
                  disabled={!doc.copy[layer]}
                  onClick={() =>
                    change((a) => {
                      const c = document.createElement('canvas'),
                        l = a.lines[layer]
                      if (l.inlineGap === undefined) l.x = 6
                      let lo = 1,
                        hi = 4096
                      for (let n = 0; n < 15; n++) {
                        l.size = (lo + hi) / 2
                        const r = paint(
                          c,
                          { ...a, art: null, logo: '' },
                          doc.copy,
                          pictures,
                        ).boxes.find((q) => q.index === layer)
                        if (r && (r.r > a.width * 0.94 || r.y < 0 || r.bottom > a.height))
                          hi = l.size
                        else lo = l.size
                      }
                      l.size = +lo.toFixed(2)
                    })
                  }
                >
                  Fit line to width
                </button>
              </>
            )}
            {number(
              line ? 'Size (px)' : 'Width (%)',
              item.size,
              (a, v) => ((a.lines[layer] ?? a.mark).size = v),
              1,
              line ? 4096 : 100,
            )}
            {number(
              line?.inlineGap !== undefined ? 'Word offset (%)' : 'X (%)',
              item.x,
              (a, v) => ((a.lines[layer] ?? a.mark).x = v),
            )}
            {number('Y (%)', item.y, (a, v) => ((a.lines[layer] ?? a.mark).y = v))}
            {number('Width (px)', b.width, (a, v) => (a.width = Math.round(v)), 64, 4096)}
            {number('Height (px)', b.height, (a, v) => (a.height = Math.round(v)), 64, 4096)}
            {!!store?.list.length && (
              <label>
                Saved revisions
                <select
                  value=""
                  onChange={(e) => {
                    const next = store.list[+e.target.value]
                    change((_, d) => Object.assign(d, structuredClone(next)))
                    select(0)
                    pick(0)
                  }}
                >
                  <option value="" disabled>
                    Restore revision…
                  </option>
                  {store.list.map((_, n) => (
                    <option key={n} value={n}>
                      v{latest - store.list.length + n + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </fieldset>
      )}
    </dialog>
  )
}
