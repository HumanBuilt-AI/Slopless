import { useState, useEffect, type ReactNode } from 'react'
import {
  filename,
  handoff,
  issues,
  production,
  safeName,
  type Portable,
  type Asset,
} from '@/lib/portable'
import type { Files } from '@/lib/brief-files'
import { starters } from '@/lib/directions'
import { request } from './client'
import { BriefCopyButton, useAction } from './shared'

function download(data: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

async function load(a: Asset, signal: AbortSignal, original = false) {
  const params = new URLSearchParams({ asset: a.id, project: a.project })
  if (original && a.original) params.set('original', a.original)
  const example = starters.find((r) => r.id === a.id)
  const response = example
    ? await fetch('/examples/' + example.example + '.jpg', { signal })
    : await request('?' + params, undefined, signal)
  if (!response.ok) throw Error()
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (!bytes.length) throw Error()
  return bytes
}

// Keep the exact checked bytes only for this brief, including across copy and download.
export function BriefDelivery({
  brief,
  children,
  primary = true,
}: {
  brief: Portable
  children: ReactNode
  primary?: boolean
}) {
  const [checked, setChecked] = useState<{ key: string; files: Files }>()
  const [attempt, retry] = useState(0)
  const { pending, error, run } = useAction()
  const key = JSON.stringify([attempt, brief.assets])
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
    const files: Files = new Map()
    const queue: Asset[] = JSON.parse(key)[1]
    async function worker() {
      while (queue.length && !signal.aborted) {
        const a = queue.shift()!
        try {
          const preview = await load(a, signal)
          const file = a.original ? await load(a, signal, true).catch(() => undefined) : preview
          files.set(a.id, { preview, file })
        } catch {
          /* Keep the name and the missing-file warning, never substitute a different asset. */
        }
      }
    }
    const timer = setTimeout(
      () =>
        Promise.all([worker(), worker(), worker()]).then(() => {
          if (!controller.signal.aborted) setChecked({ key, files })
        }),
      120,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key])
  const files = checked?.key === key ? checked.files : undefined
  const ready = !!files || !brief.assets.length
  const missing = files ? brief.assets.filter((a) => !files.get(a.id)?.file).map((a) => a.id) : []
  const available = brief.assets.filter((a) => !missing.includes(a.id))
  const logos = available.filter((a) => a.role === 'Official logo').length
  const count = available.length - logos
  const warnings = issues(brief, missing)
  const base = safeName(brief.project || 'Slopless') + '-Brief'
  function exportFiles(zip: boolean) {
    run(async () => {
      const { briefPDF, briefZip } = await import('@/lib/brief-files')
      const output = await (zip ? briefZip : briefPDF)(brief, files ?? new Map())
      download(output, base + (zip ? '.zip' : '.pdf'), zip ? 'application/zip' : 'application/pdf')
    })
  }
  return (
    <>
      <div className="brief-copy">
        <BriefCopyButton
          primary={primary}
          kind="chat"
          disabled={!ready}
          value={handoff(brief, missing)}
        />
        {children}
      </div>
      <div className="delivery">
        <p className="helper" role="status">
          {ready
            ? [
                brief.direction + ' direction',
                brief.guidelines && 'Project guidelines',
                count + (count === 1 ? ' reference image' : ' reference images'),
                logos > 0 && logos + (logos === 1 ? ' official logo' : ' official logos'),
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Checking files…'}
        </p>
        {warnings.map((warning, i) => (
          <p key={i} className="helper">
            {warning}
          </p>
        ))}
        {missing.length > 0 && (
          <button type="button" className="text-link" onClick={() => retry(attempt + 1)}>
            Check files again
          </button>
        )}
        <p className="helper">
          Copy sends text only.{' '}
          {brief.assets.length
            ? 'Attach the PDF and required originals, or unzip and attach the images directly. Original files may contain metadata.'
            : ''}
        </p>
        <div className="downloads">
          <button
            type="button"
            className="text-link"
            disabled={!ready || pending}
            onClick={() => exportFiles(false)}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="text-link"
            disabled={!ready || pending}
            onClick={() => exportFiles(true)}
          >
            Brief + assets (.zip)
          </button>
          {brief.assets.map((a, i) => {
            const file = files?.get(a.id)?.file
            return (
              file &&
              a.original &&
              production(a) && (
                <button
                  type="button"
                  className="text-link"
                  key={a.id}
                  onClick={() => download(file, filename(a, i), 'application/octet-stream')}
                >
                  Download {a.title} (original)
                </button>
              )
            )
          })}
        </div>
        {pending && <p role="status">Preparing download…</p>}
        {error && <p role="alert">Download failed. Check the files and try again.</p>}
      </div>
    </>
  )
}
