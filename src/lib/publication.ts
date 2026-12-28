import { z } from 'zod'

// Stored alongside the prompt. Renderers never need to re-run search or parse generated prose.
export const publicationSchema = z.object({
  task: z.string().max(1500),
  copy: z.array(z.string().max(1500)),
  medium: z.string(),
  approach: z.string(),
  checks: z.array(z.string()),
  origin: z.string(),
  prefer: z.string(),
  avoid: z.string(),
  decisions: z.array(z.string()),
  // Missing from briefs saved before profiles could be made from references.
  learned: z.array(z.string()).optional(),
  preferences: z.string(),
})

export type Publication = z.infer<typeof publicationSchema>

// Explicit editorial fields are optional. Unstructured tasks and rules remain verbatim.
export function editorial(p: Publication, guidelines: string) {
  const fields = new Map<string, string>()
  function collect(input: string, labels: string[]) {
    const rest: string[] = []
    for (const line of input.split('\n')) {
      const m = /^(?:\[(?:social|web|print)\]\s*)?([\w ]+):\s*(.+)$/i.exec(line)
      const key = m?.[1].toLowerCase()
      if (m && key && labels.includes(key) && !fields.has(key)) fields.set(key, m[2])
      else rest.push(line)
    }
    return rest.join('\n').trim()
  }
  const prose = collect(p.task, [
    'title',
    'deliverable',
    'specs',
    'the task',
    'the approach',
    'exact copy',
  ])
  const get = (key: string) => fields.get(key) || ''
  const colors: { name: string; hex: string }[] = [],
    fonts: { name: string; caption: string }[] = []
  const other = collect(guidelines, [
    'photography',
    'composition',
    'art direction',
    'references',
    'final check',
    'layout study',
  ])
    .split('\n')
    .filter((line) => {
      const color = /^Color: (.{1,32}?)\s+(#[0-9a-f]{6})$/i.exec(line)
      const font = /^Typeface: (.{1,48}?)\s*\|\s*(.{1,90})$/i.exec(line)
      if (color) colors.push({ name: color[1], hex: color[2] })
      if (font) fonts.push({ name: font[1], caption: font[2] })
      return !color && !font
    })
    .join('\n')
    .trim()
  const medium = get('deliverable') || p.medium
  const specs =
    get('specs') ||
    [
      p.task.match(/\b\d+\s*[×x]\s*\d+\s*(?:px|mm|cm|in)\b/i)?.[0],
      p.task.match(/\b\d+:\d+\b/)?.[0],
      p.task.match(/\b(PNG|JPEG|JPG|SVG|PDF|WebP)\b/i)?.[0],
    ]
      .filter(Boolean)
      .join('    /    ')
  const copy = get('exact copy') ? [get('exact copy').replace(/^“(.*)”$|^"(.*)"$/, '$1$2')] : p.copy
  const instructions = [get('the task'), prose].filter(Boolean).join('\n')
  const task = copy.reduce(
    (s, q) => s.replace('“' + q + '”', '[Exact copy]').replace('"' + q + '"', '[Exact copy]'),
    instructions,
  )
  return {
    get,
    medium,
    specs,
    copy,
    task,
    colors,
    fonts,
    other,
    title: get('title') || medium || 'Creative brief',
    approach: get('the approach') || p.approach,
  }
}
