import { useEffect, useState } from 'react'
import { Upload, Trash2, ArrowUpRight, ArrowRight, Plus } from 'lucide-react'
import { type Invite, type Reference, cleanTags } from '@/lib/model'
import { resolveDirection } from '@/lib/directions'
import { makeBrief } from '@/lib/brief'
import { api, type State } from './client'
import { Artwork, ProjectSelect, useAction, CopyButton } from './shared'

type Draft = Invite & { token?: string; file?: File }
export function Editor({
  item,
  library,
  draft,
  done,
  close,
}: {
  item?: Reference
  library: State
  draft: Draft
  done: (r: Reference, deleted?: boolean) => void
  close: () => void
}) {
  const [project, choose] = useState(item?.project || draft.project)
  const [file, setFile] = useState(draft.file),
    [preview, url] = useState(''),
    [title, name] = useState(item?.title || basename(draft.file))
  const [remove, confirm] = useState(false),
    [zoom, expand] = useState(false),
    [warning, warn] = useState('')
  const { error, pending, run } = useAction()
  function basename(f?: File) {
    return f?.name.replace(/\.[^.]+$/, '').slice(0, 100) || ''
  }
  function attach(f?: File) {
    if (!f || item) return
    if (!['image/png', 'image/jpeg'].includes(f.type) || f.size > 4194304) {
      warn('Choose a PNG or JPEG up to 4 MB.')
      return
    }
    warn('')
    setFile(f)
    if (!title || title === basename(file)) name(basename(f))
  }
  useEffect(() => {
    if (!file) return
    const path = URL.createObjectURL(file)
    url(path)
    return () => URL.revokeObjectURL(path)
  }, [file])
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (e.clipboardData?.files[0]) attach(e.clipboardData.files[0])
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const tags = cleanTags(String(data.get('tags')))
        run(async () => {
          if (tags.length > 12 || tags.some((t) => t.length > 40))
            throw Error('Use up to 12 tags, 40 characters each.')
          if (item) {
            const next = await api({
              action: 'edit',
              id: item.id,
              changes: {
                project,
                title,
                tags,
                source: data.get('source'),
                note: data.get('note'),
                description: data.get('description'),
              },
            })
            done(next)
          } else {
            if (!file) throw Error('Choose a screenshot first.')
            data.set('image', file)
            data.set('title', title)
            data.set('project', project)
            data.set('tags', JSON.stringify(tags))
            if (draft.token) data.set('upload', draft.token)
            done(await api(data))
          }
        })
      }}
    >
      <div className="editor">
        <div className="viewer">
          {item ? (
            <button
              type="button"
              className={'fullimage ' + (zoom ? 'zoom' : '')}
              aria-label="Toggle image size"
              onClick={() => expand(!zoom)}
            >
              <Artwork item={item} />
            </button>
          ) : (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                attach(e.dataTransfer.files[0])
              }}
            >
              <input
                aria-label="Choose screenshot"
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => attach(e.target.files?.[0])}
              />
              {preview ? (
                <>
                  <img alt="Selected screenshot" src={preview} />
                  <span>Choose another image</span>
                </>
              ) : (
                <>
                  <Upload size={28} />
                  <b>Choose a screenshot</b>
                  <span>Click, drop or paste a PNG or JPEG up to 4 MB.</span>
                </>
              )}
            </label>
          )}
          {item && (
            <div className="image-info">
              <span>
                {item.width} × {item.height} &nbsp; / &nbsp;{' '}
                {item.method === 'example'
                  ? 'Example'
                  : item.method === 'visual'
                    ? 'OpenAI analysis'
                    : 'Color analysis'}
              </span>
              <div>
                {item.colors.map((c) => (
                  <i key={c} title={c} style={{ background: c }} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="stack details">
          <label>
            Title
            <input
              name="title"
              value={title}
              maxLength={100}
              placeholder="Name this reference"
              required
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <ProjectSelect
            projects={library.projects}
            name={project}
            onChange={choose}
            locked={!!draft.token}
          />
          <label>
            Designer note
            <textarea
              name="note"
              defaultValue={item?.note ?? draft.note}
              rows={3}
              maxLength={1200}
              placeholder="What should your agent borrow or avoid?"
            />
          </label>
          <details
            className="extra-fields"
            onInvalid={(event) => {
              event.currentTarget.open = true
            }}
            open={Boolean(item?.source || item?.tags.length || draft.source)}
          >
            <summary>Tags and source link</summary>
            <div className="stack">
              <label>
                Tags
                <input
                  name="tags"
                  defaultValue={item?.tags.join(', ')}
                  placeholder="Portfolio, editorial, type"
                />
              </label>
              <label>
                Source URL{' '}
                <input
                  name="source"
                  type="url"
                  pattern="https?://.+"
                  defaultValue={item?.source ?? draft.source}
                  placeholder="https://…"
                  maxLength={1000}
                />
              </label>
            </div>
          </details>
          {item ? (
            <>
              <label>
                Design observations
                <textarea
                  name="description"
                  rows={4}
                  maxLength={1600}
                  defaultValue={item.description}
                />
              </label>
              {item.source && (
                <a href={item.source} target="_blank" rel="noreferrer">
                  Visit source <ArrowUpRight size={14} />
                </a>
              )}
            </>
          ) : (
            <>
              {library.vision && (
                <label className="opt">
                  <input type="checkbox" name="vision" value="true" />
                  Send this screenshot to OpenAI for layout and type analysis
                </label>
              )}
              <p className="helper">
                Slopless measures colors and proportions.{' '}
                {library.vision
                  ? 'Vision analysis is optional.'
                  : 'No image is sent to an AI service during upload.'}
              </p>
            </>
          )}
          {(warning || error) && <p role="alert">{warning || error}</p>}
        </div>
      </div>
      <footer>
        {item && !remove && (
          <button
            type="button"
            className="icon danger mr-auto"
            aria-label="Delete reference"
            onClick={() => confirm(true)}
            disabled={pending}
          >
            <Trash2 />
          </button>
        )}
        {remove && item ? (
          <>
            <span className="mr-auto">Permanently delete this reference?</span>
            <button type="button" className="btn" onClick={() => confirm(false)}>
              Keep
            </button>
            <button
              type="button"
              className="btn primary danger-bg"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await api({ action: 'delete', id: item.id })
                  done(item, true)
                })
              }
            >
              Delete
            </button>
          </>
        ) : (
          <>
            <button className="btn" type="button" onClick={close}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={pending || (!item && !file)}>
              {pending ? 'Saving…' : item ? 'Save changes' : 'Save reference'}
            </button>
          </>
        )}
      </footer>
    </form>
  )
}

export function NewProject({ done }: { done: (name: string) => void }) {
  const { run, error, pending } = useAction()
  return (
    <form
      className="pad stack"
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name')).trim()
        run(async () => {
          const data = await api({ action: 'project', name })
          done(data.name)
        })
      }}
    >
      <label>
        Project name
        <input
          name="name"
          maxLength={60}
          required
          placeholder="e.g. Portfolio redesign"
          autoFocus
        />
      </label>
      <p className="helper">
        Briefs combine matching project references with your chosen direction.
      </p>
      {error && <p role="alert">{error}</p>}
      <button disabled={pending} className="btn primary">
        <Plus />
        Create project
      </button>
    </form>
  )
}

export function Brief({
  library,
  start,
  initial,
}: {
  library: State
  start: string
  initial: string
}) {
  const [project, choose] = useState(start),
    [task, change] = useState(''),
    [ready, set] = useState(false)

  const [override, prefer] = useState(initial)
  const [analysis, include] = useState(true)
  const { direction, origin } = resolveDirection(library.settings, project)
  const brief = makeBrief(
    library.references,
    project,
    task.trim(),
    library.settings,
    override,
    analysis,
  )
  const prompt =
    'Use Slopless' +
    (project ? ' for project “' + project + '”' : '') +
    ' with the “' +
    brief.direction.name +
    '” direction. ' +
    (analysis ? '' : 'Set include_analysis to false. ') +
    task.trim()
  if (ready)
    return (
      <div className="brief stack pad">
        <div className="line">
          <div>
            <p className="helper">{project || 'General'}</p>
            <h3>{task}</h3>
          </div>
          <button className="btn" onClick={() => set(false)}>
            Edit task
          </button>
        </div>
        <div className="line">
          <h3>
            {brief.direction.name} · {brief.origin}
          </h3>
          <CopyButton value={brief.text} label="Copy brief" />
        </div>
        {brief.direction.prefer && <p>{brief.direction.prefer}</p>}
        {brief.direction.avoid && <p>Avoid — {brief.direction.avoid}</p>}
        {brief.direction.decisions?.map((decision) => (
          <p key={decision}>Approved — {decision}</p>
        ))}
        <h3>References</h3>
        {brief.matches.length > 0 && (
          <label className="opt">
            <input type="checkbox" checked={analysis} onChange={(e) => include(e.target.checked)} />
            Include image observations and colors
          </label>
        )}
        {brief.matches.length === 0 && (
          <p className="helper">No matching references. Use the direction and checks below.</p>
        )}
        {brief.matches.map((m) => (
          <article key={m.id} className="recommendation">
            <div className="sample">
              <Artwork item={m} />
            </div>
            <div>
              <h4>{m.title}</h4>
              <p className="helper">{m.reason}</p>
              {m.note && <p>{m.note}</p>}
              {m.description && <p className="helper">{m.description}</p>}
              {m.colors.length > 0 && (
                <div className="colors">
                  {m.colors.map((c) => (
                    <i key={c} title={c} style={{ background: c }} />
                  ))}
                </div>
              )}
              {m.source && (
                <a href={m.source} target="_blank" rel="noreferrer">
                  Visit source <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          </article>
        ))}
        <details>
          <summary>Read full brief</summary>
          <pre>{brief.text}</pre>
        </details>
        <h3>Design checks</h3>
        {brief.checks.map((g) => (
          <section key={g.name}>
            <h4>{g.name}</h4>
            <p>{g.advice}</p>
          </section>
        ))}
        <h3>Ask your connected agent</h3>
        <p>{prompt}</p>
        <CopyButton value={prompt} label="Copy prompt" />
      </div>
    )
  return (
    <form
      className="stack pad"
      onSubmit={(e) => {
        e.preventDefault()
        if (task.trim()) set(true)
      }}
    >
      <label>
        Project
        <select value={project} onChange={(e) => choose(e.target.value)}>
          <option value="">None · Direction only</option>
          {library.projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        Direction
        <select value={override} onChange={(e) => prefer(e.target.value)}>
          <option value="">
            {direction.name} · {origin}
          </option>
          {library.settings.directions.map((d) => (
            <option key={d.id}>{d.name}</option>
          ))}
        </select>
      </label>
      <p className="helper">Changing direction here affects only this brief.</p>
      <label>
        What are you designing?
        <textarea
          rows={3}
          required
          value={task}
          maxLength={1500}
          placeholder="A portfolio homepage for an architecture studio"
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button disabled={!task.trim()} className="btn primary">
        Generate brief <ArrowRight />
      </button>
    </form>
  )
}
