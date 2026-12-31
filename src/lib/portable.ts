import { studioDocument } from './studio'
import { publicationSchema } from './publication'
import { z } from 'zod'
import { fields, isLogo, originals, same, type Reference } from './model'

export const assetSchema = fields
  .pick({
    title: true,
    project: true,
    note: true,
    purpose: true,
    logoVariant: true,
    description: true,
  })
  .extend({
    id: z.string().min(1).max(128),
    role: z.enum([
      'Official logo',
      'Required image',
      'Inspiration only',
      'Visual reference',
      'Reference sheet',
    ]),
    selected: z.boolean(),
    reason: z.string().max(500),
    focus: z.array(z.string().max(50)).max(12),
    original: z.enum(originals).optional(),
    still: z.boolean(),
    colors: z.array(z.string().max(30)).max(12),
    linkedSource: z.boolean().optional(),
    cropped: z.boolean().optional(),
    sourceName: z.string().max(200).optional(),
  })
export const portableSchema = z.object({
  publication: publicationSchema.optional(),
  studio: studioDocument.optional(),
  project: z.string().max(60),
  direction: z.string().max(60),
  guidelines: z.string().max(12000),
  assets: z.array(assetSchema).max(12),
  warnings: z.array(z.string().max(500)).max(40),
})
export type Asset = z.infer<typeof assetSchema>
export type Portable = z.infer<typeof portableSchema> & { text: string }
export const safeName = (value: string) =>
  value
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 72)
    .replace(/[.-]+$/, '') || 'Untitled'
export function filename(a: Asset, i: number) {
  return (
    String(i + 1).padStart(2, '0') +
    '-' +
    safeName(a.title) +
    (a.original ? '' : '-preview') +
    '.' +
    (a.original || 'jpg')
  )
}
export const production = (a: Asset) => a.role === 'Official logo' || a.role === 'Required image'
export const sheet = (r: Reference) =>
  (r.logo || /logo|wordmark|brand mark/i.test([r.title, r.file, ...r.tags].join(' '))) &&
  /\b(?:sheet|collection|explorations?|contact sheet|mood ?board|logo board|logo options|lockups|logo grid)\b/i.test(
    [r.title, r.file, r.note].join(' ').replace(/[_-]/g, ' '),
  )

export function inventory(
  project: string,
  refs: (Reference & { reason: string; focus: string[] })[],
  selected: string[],
) {
  return refs.map((r): Asset => {
    const official = isLogo(r, project)
    return {
      linkedSource: r.source ? true : undefined,
      cropped: r.tags.some((t) => /^crop$/i.test(t)),
      id: r.id,
      project: r.project,
      title: r.title,
      sourceName: r.file?.split(/[\\/]/).pop()?.split(/[?#]/)[0],
      original: r.original,
      still: !!r.clip,
      role: r.purpose?.inspirationOnly
        ? 'Inspiration only'
        : sheet(r)
          ? 'Reference sheet'
          : official
            ? 'Official logo'
            : r.required
              ? 'Required image'
              : 'Visual reference',
      logoVariant: official ? r.logoVariant : undefined,
      selected: selected.includes(r.id),
      reason: r.reason,
      focus: r.focus,
      note: r.note,
      purpose: r.purpose,
      description: r.description,
      colors: r.colors,
    }
  })
}

export function issues(p: Portable, missing: string[] = []) {
  const warnings = [...p.warnings]
  const logos = p.assets.filter((a) => a.role === 'Official logo')
  if (logos.length > 1)
    warnings.push('Multiple official logos. Pick the intended version before production.')
  for (const a of p.assets) {
    if (missing.includes(a.id))
      warnings.push(a.title + ' is unavailable. Reattach it or rebuild the brief.')
    else if (production(a) && !a.original)
      warnings.push(a.title + ' is a JPEG preview. Attach the original for production.')
    if (
      a.role !== 'Official logo' &&
      /\b(logo|wordmark|logotype)\b/i.test([a.title, a.sourceName].join(' ').replace(/[_-]/g, ' '))
    )
      warnings.push(a.title + ' is not an approved logo. Confirm the standalone mark separately.')
    if (a.role === 'Reference sheet')
      warnings.push(a.title + ' is a sheet. Supply a standalone file before placing a logo.')
    if (a.linkedSource && missing.includes(a.id))
      warnings.push(a.title + ' has a source link in the library. No link or file was exported.')
    if (a.still)
      warnings.push(a.title + ' is a still frame. Attach the clip separately for motion.')
    if (!same(a.project, p.project) && !a.id.startsWith('starter-'))
      warnings.push(a.title + ' comes from ' + a.project + ' via this Direction.')
  }
  return warnings
}
export function handoff(p: Portable, missing: string[] = []) {
  const warnings = issues(p, missing)
  return [
    p.text,
    ...(warnings.length ? ['', 'Preflight', ...warnings.map((w) => '• ' + w)] : []),
  ].join('\n')
}

// Do not pass storage links, embedded data or credentials from pasted documents into a handoff.
export function portableContent(p: Portable): Portable {
  let changed = false
  function clean(s: string) {
    const result = s.replace(
      /(?:https?:\/\/[^\s<>"]+(?:[?&](?:token|signature|x-amz-signature|sig|access_token|expires)=|\/storage\/v1\/object\/sign\/)[^\s<>"]*|data:[^,\s]+;base64,[a-z0-9+\/=]+|(?:file:\/\/|\/(?:Users|private|home)\/)[^\s<>"]+|Bearer [a-z0-9_.~-]{16,}|sk-[a-z0-9_-]{20,})/gi,
      '[private value omitted]',
    )
    if (result !== s) changed = true
    return result
  }
  // IDs and project keys are for authorized local lookup, never generated from text.
  const sanitized = JSON.parse(JSON.stringify(p), (key, value) =>
    typeof value === 'string' && !['id', 'project'].includes(key) ? clean(value) : value,
  ) as Portable
  if (changed)
    sanitized.warnings.push('Private values were omitted. Review the exact wording before sharing.')
  return sanitized
}
