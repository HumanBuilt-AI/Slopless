import { lazy, Suspense, useState, useEffect, type ReactNode } from 'react'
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
import { studioEnabled } from '@/lib/features'
import { starters } from '@/lib/directions'
import { request } from './client'
import { BriefCopyButton, useAction } from './shared'

const emptyFiles: Files = new Map()
const Studio = lazy(() => import('./studio'))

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
  briefId,
  onStudioClose,
}: {
  brief: Portable
  children: ReactNode
  briefId?: string
  onStudioClose?: () => void
  primary?: boolean
}) {
  const [editing, edit] = useState<{ brief: Portable; files: Files; briefId?: string }>()
  const [checked, setChecked] = useState<{ key: string; files: Files }>()
  const [attempt, retry] = useState(0)
  const { pending, error, run } = useAction()
  // The editor only needs production originals. Keep the complete manifest in the brief.
  const inputs =
    studioEnabled && onStudioClose
      ? brief.assets.filter((a) => production(a) && a.original && !a.still)
      : brief.assets
  const key = JSON.stringify([attempt, inputs])
  useEffect(() => {
    if (!JSON.parse(key)[1].length) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
    const files: Files = new Map()
    const queue: Asset[] = JSON.parse(key)[1]
    async function worker() {
      while (queue.length && !signal.aborted) {
        const a = queue.shift()!
        try {
          const file = await load(a, signal, !!a.original).catch(() => undefined)
          let darkBacking = false
          let paperCrop = false
          let preview = a.original ? undefined : file
          if (file && a.original) {
            // Resize a decoded copy for the page, never replace the attachment.
            const image = new Image()
            const url = URL.createObjectURL(
              new Blob([new Uint8Array(file)], {
                type:
                  a.original === 'svg'
                    ? 'image/svg+xml'
                    : 'image/' + (a.original === 'jpg' ? 'jpeg' : a.original),
              }),
            )
            try {
              image.src = url
              await image.decode()
              const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight))
              const canvas = document.createElement('canvas')
              canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
              canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
              canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
              if (a.role === 'Official logo') {
                const pixels = canvas
                  .getContext('2d')!
                  .getImageData(0, 0, canvas.width, canvas.height).data
                let weight = 0,
                  luminance = 0
                for (let j = 0; j < pixels.length; j += 4) {
                  weight += pixels[j + 3]
                  luminance +=
                    pixels[j + 3] *
                    (0.213 * pixels[j] + 0.715 * pixels[j + 1] + 0.072 * pixels[j + 2])
                }
                // For opaque crops, extend the existing backing. For transparent marks,
                // contrast with the visible ink, ignoring invisible pixels.
                const opaque = weight >= 0.99 * 255 * (pixels.length / 4)
                // Limit paper blending to fully opaque crops with light corners.
                const bottom = (canvas.height - 1) * canvas.width
                paperCrop =
                  a.cropped === true &&
                  weight === 255 * (pixels.length / 4) &&
                  [0, canvas.width - 1, bottom, bottom + canvas.width - 1].every(
                    (i) => Math.min(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]) > 230,
                  )
                darkBacking =
                  weight > 0 && (opaque ? luminance / weight < 110 : luminance / weight > 160)
              }
              const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, 'image/png'),
              )
              if (blob) preview = new Uint8Array(await blob.arrayBuffer())
            } catch {
              /* Use the private still when this browser cannot decode an original. */
            } finally {
              URL.revokeObjectURL(url)
            }
          }
          if (!preview && a.original) preview = await load(a, signal).catch(() => undefined)
          if (preview || file) files.set(a.id, { preview, file, darkBacking, paperCrop })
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
  const ready = !!files || !inputs.length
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
  const launch = studioEnabled && (
    <>
      <button
        type="button"
        disabled={!ready || pending}
        onClick={() => edit({ brief, files: files ?? new Map(), briefId })}
      >
        {ready ? 'Open in Studio' : 'Checking Studio assets…'}
      </button>
      {editing && (
        <Suspense fallback={<span role="status">Opening Studio…</span>}>
          <Studio {...editing} close={() => edit(undefined)} />
        </Suspense>
      )}
    </>
  )
  if (studioEnabled && onStudioClose)
    return ready ? (
      <Suspense fallback={<span role="status">Opening Studio…</span>}>
        <Studio brief={brief} files={files ?? emptyFiles} briefId={briefId} close={onStudioClose} />
      </Suspense>
    ) : (
      <span role="status">Checking files…</span>
    )
  return (
    <>
      <div className="brief-copy">
        <BriefCopyButton primary={primary} kind="chat" value={handoff(brief, missing)} />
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
            ? 'Attach the PDF next. If the chat can’t read its files, unzip and attach the originals individually. Originals may contain metadata.'
            : ''}
        </p>
        <div className="downloads">
          {launch}
          <button
            type="button"
            className="text-link"
            disabled={!ready || pending}
            onClick={() => exportFiles(false)}
          >
            Download brief (PDF)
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
