import { strToU8, zipSync } from 'fflate'
import { filename, handoff, issues, production, type Portable } from './portable'
import { renderBrief, type FontLoader } from './brief-pdf'

export type Attachment = {
  paperCrop?: boolean
  darkBacking?: boolean
  preview?: Uint8Array
  file?: Uint8Array
}
export type Files = Map<string, Attachment>

export function delivery(p: Portable, files: Files) {
  const missing: string[] = []
  const entries: Record<string, Uint8Array> = {}
  const used = new Set<string>()
  const assets = p.assets.map((a, i) => {
    const bytes = files.get(a.id)?.file
    const name = filename(a, i)
    const source = a.sourceName
    // The same filename can occur in multiple uploads or across storage providers.
    const attachment =
      source &&
      a.original &&
      /^[\w -][\w .-]*\.[a-z]+$/i.test(source) &&
      source.toLowerCase().endsWith('.' + a.original) &&
      !used.has(source.toLowerCase())
        ? source
        : name
    let unique = attachment
    while (used.has(unique.toLowerCase())) unique = '_' + unique
    used.add(unique.toLowerCase())
    const file = bytes?.length
      ? (a.role === 'Official logo' ? 'Brand/' : 'References/') + name
      : null
    if (file && bytes) entries[file] = bytes
    else missing.push(a.id)
    return {
      ...a,
      priority: i + 1,
      file,
      attachment: file ? unique : null,
      status: !file ? 'missing' : a.original ? 'original' : 'preview',
      separatelyRequired: a.still || (production(a) && (!file || !a.original)),
    }
  })
  return { assets, entries, missing, warnings: issues(p, missing) }
}
export async function briefPDF(p: Portable, files: Files, load?: FontLoader) {
  return renderBrief(p, files, delivery(p, files), load)
}
export async function briefZip(p: Portable, files: Files, load?: FontLoader) {
  const record = delivery(p, files)
  const pdf = await renderBrief(p, files, record, load)
  const { entries, assets, warnings, missing } = record
  const text = handoff(p, missing)
  entries['Brief.pdf'] = pdf
  // An indented code block keeps untrusted Markdown, links and HTML inert.
  entries['Brief.md'] = strToU8(
    '# Creative brief\n\n' +
      text
        .split('\n')
        .map((s) => '    ' + s)
        .join('\n'),
  )
  entries['Brief.txt'] = strToU8(text)
  if (p.guidelines) entries['Brand/Guidelines.txt'] = strToU8(p.guidelines)
  entries['manifest.json'] = strToU8(
    JSON.stringify(
      { version: 1, project: p.project, direction: p.direction, warnings, assets },
      null,
      2,
    ),
  )
  return zipSync(entries, { level: 0 })
}
