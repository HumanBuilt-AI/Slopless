import sharp from 'sharp'
import { z } from 'zod'

// A capture is data, never a URL or a path for the MCP server to open.
const count = z.number().int().min(0).max(100_000)
const measurements = z.strictObject({
  overflow: count,
  equalGrids: count,
  iconCards: count,
  pillHero: z.boolean(),
  pills: count,
  gradients: count,
  shadows: count,
  glass: count,
  flatHeadings: z.boolean(),
  bodyAndDisplayInter: z.boolean(),
  repeatingMotion: count,
  // Limit the copy sample to headings and short lead-in text. Never echo it.
  copy: z.array(z.string().max(180)).max(20),
})
export type Measurements = z.infer<typeof measurements>
const width = z.number().int().min(160).max(7680)
export const captures = z
  .array(
    z.strictObject({
      width: width.describe('Viewport width in CSS pixels before resizing.'),
      screenshot: z
        .string()
        .min(4)
        .max(131072)
        .describe('Authorized, non-sensitive render as raw base64 PNG or JPEG, up to 96 KiB.'),
      measurements: measurements
        .optional()
        .describe('Optional browser readings from the Slopless capture helper.'),
    }),
  )
  .min(1)
  .max(2)

export const guardrails = {
  hero: 'Give the lead one specific product example. Keep a badge and two actions only if each helps a distinct decision.',
  rhythm:
    'Break repeated equal grids where sections serve different purposes. Keep consistent rows for comparison.',
  cards:
    'Replace interchangeable icon, heading and paragraph tiles with real examples or a short list.',
  effects:
    'Remove the competing pills, shadows, glass or gradients that do least to explain the hierarchy.',
  type: 'Separate heading levels with scale, spacing or weight. Preserve the approved type family.',
  palette: 'Check the blue and violet treatment against the brand or selected color reference.',
  copy: 'Replace interchangeable promises with the actual task, object and outcome. Cut any added line that could sit on any other business’s design.',
  motion: 'Stop decorative loops when idle and check the reduced-motion experience.',
}
export const instructions =
  'Check for repeated templates, decorative effects, flat type, default palettes and generic promises. Use the brief, approved decisions and reference focus to protect intentional choices. With permission, supply captures to review_design for measured checks. For local previews use npm run review:page in the Slopless checkout. Recheck the same widths after fixes.'
// Posters and posts have no hero section, card grid or idle animation.
export const stillGuardrails = {
  rhythm:
    'Compose the whole sheet as one picture. Replace web page sections, card grids and captioned panels with one dominant idea.',
  effects: guardrails.effects,
  type: 'Separate the main message from supporting lines with a large jump in scale. Preserve the approved type family.',
  palette: guardrails.palette,
  copy: guardrails.copy,
}
export const stillInstructions =
  'Check for web page layouts, decorative effects, flat type, default palettes and generic promises. Use the brief, approved decisions and reference focus to protect intentional choices. Recheck the exported file after fixes.'
const styleRule = z.enum(
  Object.keys(guardrails) as [keyof typeof guardrails, ...(keyof typeof guardrails)[]],
)
const rule = z.union([styleRule, z.enum(['blank', 'overflow', 'placeholder'])])
type Rule = z.infer<typeof rule>
export const strictness = z.enum(['balanced', 'strict'])
export const intentional = z
  .array(
    z.strictObject({
      rule: styleRule,
      reason: z.string().trim().min(1).max(180),
    }),
  )
  .max(styleRule.options.length)
export const auditState = z.strictObject({
  strictness,
  views: z
    .array(z.strictObject({ width, measured: z.boolean() }))
    .min(1)
    .max(2),
  intentional,
  reference: z
    .strictObject({ brief_id: z.string().length(64), id: z.string().min(1).max(128) })
    .optional(),
  open: z.array(z.strictObject({ width, rule })).max(2 * (styleRule.options.length + 3)),
})
type AuditState = z.infer<typeof auditState>
export type Comparison = NonNullable<AuditState['reference']> & {
  bytes: Buffer
  color: boolean
  layout: boolean
}

// Work on the same small grid for captures and saved images. Measure tone,
// palette and where edges fall. These measurements cannot identify a font or author.
async function analyze(bytes: Buffer) {
  try {
    const header = bytes.subarray(0, 8).toString('hex')
    if (!header.startsWith('ffd8ff') && header !== '89504e470d0a1a0a') throw Error()
    const image = sharp(bytes, { limitInputPixels: 12_000_000, failOn: 'warning' })
    const meta = await image.metadata()
    if (
      !['jpeg', 'png'].includes(meta.format) ||
      (meta.pages ?? 1) !== 1 ||
      Math.min(meta.width, meta.height) < 48
    )
      throw Error()
    const n = 96
    const pixels = await image
      .rotate()
      .flatten({ background: '#fff' })
      .resize(n, n, { fit: 'fill' })
      .toColourspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer()
    const lanes = [0, 0, 0]
    // Quantize RGB into 512 bins. Only return summaries, never the raw pixels.
    const bins = new Map<number, number>()
    let blue = 0,
      violet = 0,
      light = 0,
      dark = 0
    const min = [255, 255, 255],
      max = [0, 0, 0]
    for (let i = 0; i < pixels.length; i += 3) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2]
      const bin = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
      bins.set(bin, (bins.get(bin) ?? 0) + 1)
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if (y > 190) light++
      if (y < 75) dark++
      if (b > 145 && b - g > 50 && b - r > 25) {
        if (g - r > 15) blue++
        if (r - g > 25) violet++
      }
      const x = (i / 3) % n
      for (let c = 0; c < 3; c++) {
        const v = pixels[i + c]
        min[c] = Math.min(min[c], v)
        max[c] = Math.max(max[c], v)
        const dx = x ? Math.abs(v - pixels[i + c - 3]) : 0
        const dy = i >= n * 3 ? Math.abs(v - pixels[i + c - 3 * n]) : 0
        lanes[Math.floor(x / 32)] += dx + dy
      }
    }
    const percent = (v: number) => Math.round((100 * v) / (n * n))
    const total = lanes.reduce((a, b) => a + b, 0)
    return {
      bins,
      area: n * n,
      blank: max.every((v, c) => v - min[c] < 4),
      color: {
        dominant: [...bins]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([key, area]) => ({
            swatch:
              '#' +
              Buffer.from([key >> 6, (key >> 3) & 7, key & 7].map((v) => v * 32 + 16)).toString(
                'hex',
              ),
            percent: percent(area),
          }))
          .filter((bin) => bin.percent > 0),
        light: percent(light),
        dark: percent(dark),
        blue: percent(blue),
        violet: percent(violet),
      },
      edge_share: lanes.map((v) => Math.round((100 * v) / (total || 1))),
    }
  } catch {
    throw Error('Use a single valid PNG or JPEG, at least 48px per side and at most 12 megapixels.')
  }
}

type Finding = {
  width: number
  rule: Rule
  source: 'pixels' | 'browser'
  observation: string
  fix: string
  disposition: 'issue' | 'suggestion' | 'intentional'
  reason?: string
}
type AuditOptions = {
  captures?: z.infer<typeof captures>
  strictness?: AuditState['strictness']
  intentional?: AuditState['intentional']
}
export async function inspectRenders(
  options: AuditOptions,
  previous?: AuditState,
  compare?: Comparison,
) {
  if (!options.captures) {
    if (previous || compare || options.intentional || options.strictness)
      throw Error('Supply captures for measured checks and every measured recheck.')
    return
  }
  const mode = options.strictness ?? previous?.strictness ?? 'balanced'
  const kept = options.intentional ?? previous?.intentional ?? []
  const views = options.captures
    .map((c) => ({ width: c.width, measured: !!c.measurements }))
    .sort((a, b) => a.width - b.width)
  const reference = compare && { brief_id: compare.brief_id, id: compare.id }
  if (
    new Set(views.map((v) => v.width)).size !== views.length ||
    new Set(kept.map((k) => k.rule)).size !== kept.length
  )
    throw Error('Use each viewport width and intentional rule once.')
  if (
    previous &&
    (mode !== previous.strictness ||
      JSON.stringify(views) !== JSON.stringify(previous.views) ||
      previous.reference?.brief_id !== reference?.brief_id ||
      previous.reference?.id !== reference?.id)
  )
    throw Error('Recheck with the same widths, browser coverage, strictness and saved reference.')
  const target = compare && (await analyze(compare.bytes))
  const findings: Finding[] = []
  const screens = []
  for (const { width, screenshot, measurements: m } of options.captures) {
    const bytes = Buffer.from(screenshot, 'base64')
    if (bytes.toString('base64') !== screenshot)
      throw Error('Supply a base64 screenshot without a data URL prefix.')
    const pixels = await analyze(bytes)
    const { color, edge_share } = pixels
    // Histogram intersection is descriptive. Closer is not a design goal.
    const overlap =
      target && compare?.color
        ? [...pixels.bins].reduce(
            (total, [bin, size]) => total + Math.min(size, target.bins.get(bin) ?? 0),
            0,
          )
        : undefined
    screens.push({
      width,
      coverage: m ? 'pixels_and_browser' : 'pixels_only',
      color,
      edge_share,
      ...(target && compare
        ? {
            reference: {
              id: compare.id,
              ...(compare.color && {
                color: target.color,
                palette_overlap_percent: Math.round((100 * (overlap ?? 0)) / pixels.area),
                tone_delta_points: {
                  light: color.light - target.color.light,
                  dark: color.dark - target.color.dark,
                },
              }),
              ...(compare.layout && {
                edge_share: target.edge_share,
                edge_delta_points: edge_share.map((v, i) => v - target.edge_share[i]),
              }),
            },
          }
        : {}),
    })
    function flag(rule: Rule, observation: string, strong: boolean, fix?: string) {
      const reason = kept.find((k) => k.rule === rule)?.reason
      findings.push({
        width,
        rule,
        observation,
        source: rule === 'blank' || rule === 'palette' ? 'pixels' : 'browser',
        fix: fix ?? guardrails[rule as keyof typeof guardrails],
        disposition: reason ? 'intentional' : strong || mode === 'strict' ? 'issue' : 'suggestion',
        ...(reason && { reason }),
      })
    }
    if (pixels.blank)
      flag(
        'blank',
        'The sampled viewport is nearly uniform.',
        true,
        'Check loading and visibility, then recapture the rendered page.',
      )
    if (color.blue >= 8 && color.violet >= 8)
      flag(
        'palette',
        color.blue + '% blue and ' + color.violet + '% violet in the viewport.',
        false,
      )
    if (!m) continue
    if (m.overflow > 2)
      flag(
        'overflow',
        'Document extends ' + m.overflow + 'px past the viewport.',
        true,
        'Find the wide element and contain it without hiding required content.',
      )
    if (m.pillHero)
      flag(
        'hero',
        'Centered headline with a pill, lead paragraph and two actions.',
        m.equalGrids > 0 && m.iconCards >= 3,
      )
    if (m.equalGrids >= 2)
      flag('rhythm', m.equalGrids + ' groups repeat a three-column grid.', m.iconCards >= 6)
    if (m.iconCards >= 3)
      flag(
        'cards',
        m.iconCards + ' sibling tiles repeat an icon, heading and description.',
        m.iconCards >= 6,
      )
    if ([m.gradients >= 3, m.shadows >= 5, m.pills >= 6, m.glass >= 3].filter(Boolean).length >= 2)
      flag(
        'effects',
        m.gradients +
          ' gradients, ' +
          m.shadows +
          ' shadows, ' +
          m.pills +
          ' pills and ' +
          m.glass +
          ' blurred surfaces.',
        false,
      )
    if (m.flatHeadings)
      flag(
        'type',
        'Different heading levels share the same size and weight.' +
          (m.bodyAndDisplayInter ? ' Both heading and body use Inter.' : ''),
        false,
      )
    if (m.repeatingMotion >= 3)
      flag('motion', m.repeatingMotion + ' elements have continuous animation.', false)
    const phrases = new Set(
      m.copy.flatMap(
        (line) =>
          line
            .toLowerCase()
            .match(
              /\b(?:unlock (?:your|the) (?:full )?potential|the future of|elevate your|take .{1,35} to the next level|supercharge your|seamless(?:ly)?|revolutioniz(?:e|ing)|game[ -]chang(?:er|ing)|cutting[ -]edge|next[ -]generation|empower(?:ing)? (?:your|teams))\b/g,
            ) ?? [],
      ),
    )
    if (phrases.size >= 2)
      flag(
        'copy',
        phrases.size + ' different stock phrases in headings and lead copy.',
        phrases.size >= 3,
      )
    if (
      m.copy.some((line) =>
        /\b(lorem ipsum|your headline here|insert (?:headline|copy) here)\b/i.test(line),
      )
    )
      flag(
        'placeholder',
        'Placeholder text remains in the visible copy.',
        true,
        'Replace the placeholder with verified product copy.',
      )
  }
  const open = findings
    .filter((f) => f.disposition === 'issue')
    .map(({ width, rule }) => ({ width, rule }))
  const state: AuditState = { views, strictness: mode, intentional: kept, reference, open }
  const removed =
    previous?.open.filter((p) => !findings.some((f) => p.width === f.width && p.rule === f.rule)) ??
    []
  return {
    state,
    report: {
      status: open.length ? 'issues' : 'no_open_findings',
      screens,
      findings,
      removed,
      strictness: mode,
    },
  }
}
