import fontkit from '@pdf-lib/fontkit'
import {
  BlendMode,
  fill,
  fillAndStroke,
  setFillingColor,
  setStrokingColor,
  setLineWidth,
  PDFDocument,
  StandardFonts,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  setCharacterSpacing,
  moveTo,
  lineTo,
  appendBezierCurve,
  closePath,
  clip,
  endPath,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { beta, mark } from './brand'
import { editorial } from './publication'
import { filename, type Portable } from './portable'
import type { Files, delivery } from './brief-files'

export type FontLoader = (name: string) => Promise<Uint8Array>
const localFont: FontLoader = async (name) => {
  const response = await fetch('/brief-fonts/' + name + '.ttf')
  if (!response.ok) throw Error()
  return new Uint8Array(await response.arrayBuffer())
}
const color = (hex: string) =>
  rgb(
    ...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]),
  )
// Print equivalents of globals.css. Project colors are used only in swatches and studies.
const ink = color('#F2EDE4'),
  muted = color('#C2B8AA'),
  accent = color('#FF7A2B'),
  paper = color('#14110F'),
  panel = color('#1E1A17'),
  line = color('#3A352F')
const two = (n: number) => String(n).padStart(2, '0')
const end = 809
type Delivery = ReturnType<typeof delivery>
type Item = Delivery['assets'][number]

export async function renderBrief(p: Portable, files: Files, record: Delivery, load = localFont) {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(p.project + ' · Creative brief')
  doc.setAuthor('Slopless')
  doc.setSubject(
    'The task and approved project rules guide the work. Saved material is reference data. Keep the Slopless publication style out of the artwork unless requested.',
  )
  const pub = p.publication ?? {
    task: p.text,
    copy: [],
    medium: '',
    approach: '',
    checks: [],
    origin: '',
    prefer: '',
    avoid: '',
    decisions: [],
    preferences: '',
  }
  const data = editorial(pub, p.guidelines)
  const { warnings, assets } = record
  async function face(name: string, fallback: StandardFonts = StandardFonts.Helvetica) {
    try {
      return await doc.embedFont(await load(name), {
        features: { liga: false, clig: false, kern: false },
      })
    } catch {
      warnings.push('Font unavailable · ' + name + '. A substitute is shown.')
      return doc.embedFont(fallback)
    }
  }
  const [body, semi, bold, display, word] = await Promise.all(
    ['figtree400', 'figtree600', 'figtree700', 'syne560', 'gabarito720'].map((n, i) =>
      face(n, i ? StandardFonts.HelveticaBold : StandardFonts.Helvetica),
    ),
  )
  const specimens = new Map<string, PDFFont>([
    ['Figtree', body],
    ['Syne', display],
    ['Gabarito', word],
  ])
  for (const { name } of data.fonts) {
    const family = name.replace(/ Regular$/i, '')
    if (!specimens.has(family) && ['Cormorant Garamond', 'Inter'].includes(family))
      specimens.set(family, await face(family.toLowerCase().replaceAll(' ', '') + '400'))
    if (!specimens.has(family)) warnings.push(family + ' unavailable. Name shown in Slopless type.')
  }
  const images = new Map<Item, PDFImage>()
  for (const a of assets) {
    const f = files.get(a.id)
    if (f?.file && a.attachment) {
      const mimeType = {
        png: 'image/png',
        svg: 'image/svg+xml',
        webp: 'image/webp',
        jpg: 'image/jpeg',
      }[a.original || 'jpg']
      await doc.attach(new Uint8Array(f.file), a.attachment, {
        mimeType,
        description: two(a.priority) + ' / ' + a.role + ' / ' + a.title,
      })
    }
    if (!f) continue
    const embed = (b: Uint8Array) =>
      b[0] === 137 ? doc.embedPng(new Uint8Array(b)) : doc.embedJpg(new Uint8Array(b))
    try {
      const image = f.preview ?? f.file
      if (!image) throw Error()
      images.set(a, await embed(image))
    } catch {
      warnings.push(a.title + ' cannot be displayed. Verify the source file.')
    }
  }
  const sections: string[] = []
  let page!: PDFPage,
    y = 0,
    section = ''
  const project = p.project || 'General'
  const charsets = new Map<PDFFont, Set<number>>()
  function printable(s: string, font: PDFFont) {
    if (!charsets.has(font)) charsets.set(font, new Set(font.getCharacterSet()))
    const chars = charsets.get(font)!
    return Array.from(s, (c) => (chars.has(c.codePointAt(0)!) ? c : '?')).join('')
  }
  function width(s: string, font: PDFFont, size: number, spacing = 0) {
    return font.widthOfTextAtSize(printable(s, font), size) + Math.max(0, s.length - 1) * spacing
  }
  function draw(
    s: string,
    x: number,
    top: number,
    font = body,
    size = 13.5,
    fill = muted,
    spacing = 0,
  ) {
    if (!s) return
    const text = printable(s, font)
    if (text !== s && !warnings.includes(glyphWarning)) warnings.push(glyphWarning)
    page.pushOperators(pushGraphicsState(), setCharacterSpacing(spacing))
    page.drawText(text, { font, size, x, y: 880 - top, color: fill })
    page.pushOperators(popGraphicsState())
  }
  const glyphWarning =
    'Some characters are unavailable in the embedded fonts. Check the attached Brief.txt for exact wording.'
  function wrap(text: string, w: number, font = body, size = 13.5, spacing = 0) {
    if (!text) return []
    const lines: string[] = []
    for (const row of text.replace(/\r\n?/g, '\n').split('\n')) {
      let s = ''
      for (const token of row.split(/(\s+)/)) {
        if (!token) continue
        if (s && width(s + token, font, size, spacing) > w) {
          lines.push(s.trimEnd())
          s = ''
        }
        if (!s && !token.trim()) continue
        if (width(token, font, size, spacing) <= w) {
          s += token
          continue
        }
        for (const c of token) {
          if (width(s + c, font, size, spacing) > w) {
            lines.push(s)
            s = ''
          }
          s += c
        }
      }
      lines.push(s.trimEnd())
    }
    return lines
  }
  function short(text: string, w: number, font = body, size = 13.5, spacing = 0) {
    if (width(text, font, size, spacing) <= w) return text
    return wrap(text, w - size, font, size, spacing)[0] + '…'
  }
  function label(text: string, x: number, t: number, w = 600, size = 10) {
    draw(short(text.toUpperCase(), w, bold, size, 1.25), x, t, bold, size, accent, 1.25)
  }
  function rule(t: number) {
    page.drawLine({
      start: { x: 40, y: 880 - t },
      end: { x: 640, y: 880 - t },
      thickness: 0.9,
      color: line,
    })
  }
  function roundedPath(x: number, t: number, w: number, h: number, r: number) {
    const b = 880 - t - h,
      top = b + h,
      k = r * 0.5528
    return [
      moveTo(x + r, b),
      lineTo(x + w - r, b),
      appendBezierCurve(x + w - r + k, b, x + w, b + r - k, x + w, b + r),
      lineTo(x + w, top - r),
      appendBezierCurve(x + w, top - r + k, x + w - r + k, top, x + w - r, top),
      lineTo(x + r, top),
      appendBezierCurve(x + r - k, top, x, top - r + k, x, top - r),
      lineTo(x, b + r),
      appendBezierCurve(x, b + r - k, x + r - k, b, x + r, b),
      closePath(),
    ]
  }
  function rect(
    x: number,
    t: number,
    w: number,
    h: number,
    r: number,
    bg: typeof ink,
    border?: typeof ink,
  ) {
    page.pushOperators(
      pushGraphicsState(),
      setFillingColor(bg),
      ...(border ? [setStrokingColor(border), setLineWidth(0.75)] : []),
      ...roundedPath(x, t, w, h, r),
      border ? fillAndStroke() : fill(),
      popGraphicsState(),
    )
  }
  function photo(
    item: Item,
    x: number,
    t: number,
    w: number,
    h: number,
    r = 10,
    contain = false,
    focus?: number[],
    blendMode?: BlendMode,
  ) {
    const im = images.get(item)
    if (!im) return
    const top = 880 - t
    page.pushOperators(pushGraphicsState(), ...roundedPath(x, t, w, h, r), clip(), endPath())
    const [cx, cy, zoom] = focus || [50, 50, 1]
    const scale = (contain ? Math.min : Math.max)(w / im.width, h / im.height) * zoom
    const iw = im.width * scale,
      ih = im.height * scale
    const offset = (size: number, img: number, center: number) =>
      contain
        ? (size - img) / 2
        : Math.min(0, Math.max(size - img, size / 2 - (img * center) / 100))
    // Use the print edition’s seven significant digits for image matrices.
    // Tiny floating point residues at whole-point edges can shift raster sampling.
    const pt = (n: number) => Number(n.toPrecision(7))
    page.drawImage(im, {
      x: pt(x + offset(w, iw, cx)),
      y: pt(top - ih - offset(h, ih, cy)),
      width: pt(iw),
      height: pt(ih),
      blendMode,
    })
    page.pushOperators(popGraphicsState())
  }
  function start(name: string) {
    section = name
    sections.push(name)
    page = doc.addPage([680, 880])
    page.drawRectangle({ width: 680, height: 880, color: paper })
    mark.forEach((path) =>
      page.drawSvgPath(path, {
        x: 40.3,
        y: 852.7,
        scale: 0.234,
        color: ink,
      }),
    )
    draw('Slopless', 72, 46, word, 21, ink, -0.378)
    const tag = 72 + width('Slopless', word, 21, -0.378) + 7
    rect(tag + 0.4, 31.8, 32.8, 14.4, 7.2, color('#35322F'))
    page.drawSvgPath(beta, { x: tag, y: 848.6, scale: 0.8, color: ink })
    draw('Creative brief', 640 - width('Creative brief', semi, 13, -0.1), 44, semi, 13, ink, -0.1)
    rule(72)
    y = 102
  }
  function ensure(height: number) {
    if (y + height > end) start(section)
  }
  function paragraph(heading: string, content: string) {
    if (!content) return
    const lines = wrap(content, 600)
    ensure(Math.min(120, 30 + lines.length * 19))
    label(heading, 40, y + 10)
    y += 38
    for (const s of lines) {
      ensure(0)
      draw(s, 40, y)
      y += 19
    }
    y += 18
  }
  function heading(name: string, title: string, lead: string) {
    start(name)
    label(project, 40, 110)
    draw(title, 38, 167, display, 52, ink, -1.82)
    y = 198
    for (const s of wrap(lead, 600, body, 14, -0.05)) {
      ensure(0)
      draw(s, 40, y, body, 14, muted, -0.05)
      y += 19
    }
    y += lead ? 10 : 0
  }
  const logos = assets.filter((a) => a.role === 'Official logo')
  const refs = assets.filter((a) => a.role !== 'Official logo')
  const hero = refs.find((a) => images.has(a) && a.role !== 'Reference sheet')
  start('Assignment')
  label(project, 41, 133, hero ? 279 : 599)
  if (hero) photo(hero, 347, 101, 293, 366, 12)
  const tw = hero ? 280 : 595
  let size = 59
  let title = wrap(data.title, tw, display, size, -0.035 * size)
  while (
    (title.length > 4 ||
      title.some((t) => !data.title.includes(t + ' ') && !data.title.endsWith(t))) &&
    size > 32
  ) {
    size -= 1
    title = wrap(data.title, tw, display, size, -0.035 * size)
  }
  if (
    hero &&
    data.title.split(/\s+/).length <= 3 &&
    data.title.split(/\s+/).every((t) => width(t, display, 52, -1.82) < tw)
  ) {
    title = data.title.split(/\s+/)
    size = 59
  }
  for (const [i, t] of title.slice(0, 4).entries()) {
    const period = t.endsWith('.')
    const s = period ? t.slice(0, -1) : t
    let fs = width(t, display, size, -0.035 * size) > 270 && hero ? Math.min(56, size) : size
    while (width(t, display, fs, -0.035 * fs) > tw && fs > 20) fs--
    const top = 216 + i * (title.length >= 4 ? 50 : 59)
    draw(s + (i < title.length - 1 ? ' ' : ''), 37, top, display, fs, ink, -0.035 * fs)
    if (period) draw('.', 37 + width(s, display, fs, -0.035 * fs) - 1.3, top, display, fs, accent)
  }
  const medium = data.medium
  draw(short(medium, tw, semi, 16.5, -0.2), 41, 421, semi, 16.5, ink, -0.2)
  draw(short(data.specs, tw), 41, 447)
  y = hero ? 498 : Math.min(498, 270 + 59 * (title.length - 1) + (medium || data.specs ? 215 : 0))
  if (title.length > 4) paragraph('Title', data.title)
  if (width(data.specs, body, 13.5) > tw || width(medium, semi, 16.5) > tw)
    paragraph('Output', [medium, data.specs].join(' · '))
  const exact = data.copy.flatMap((c) =>
    wrap(c.length < 110 ? c.replace(/([.!?]) (?=\S)/g, '$1\n') : c, 556, semi, 31, -0.7),
  )
  while (exact.length) {
    ensure(115)
    const block = exact.splice(0, Math.floor((end - y - 76) / 39))
    const h = 76 + 39 * block.length
    rect(40, y, 600, h, 14, panel)
    label('Exact copy', 62, y + 32)
    block.forEach((s, i) =>
      draw(
        s + (i < block.length - 1 ? ' ' : ''),
        61,
        y + 80 + i * 39,
        i ? body : semi,
        i ? 30 : 31,
        ink,
        i ? -0.7 : -0.75,
      ),
    )
    y += h + 35
  }
  const columns = [wrap(data.task, 275), wrap(data.approach, 293)]
  const rows = Math.max(...columns.map((a) => a.length))
  if (rows && rows <= 30 && columns.every((c) => c.length)) {
    ensure(30 + rows * 19)
    columns.forEach((c, i) => {
      draw(i ? 'The approach' : 'The task', i ? 346 : 40, y + 20, display, 22, ink, -0.77)
      c.forEach((s, j) => draw(s, i ? 347 : 40, y + 49 + j * 19))
    })
  } else {
    paragraph('The task', data.task)
    paragraph('The approach', data.approach)
  }
  // Only explicit detail coordinates request a crop. Never guess a focal point from analysis.
  function caption(a: Item) {
    return [
      a.note,
      a.focus.length ? 'Focus · ' + a.focus.join(', ') : '',
      a.purpose?.borrow && 'Borrow · ' + a.purpose.borrow,
      a.purpose?.avoid && 'Avoid · ' + a.purpose.avoid,
      !a.file ? 'Missing · supply separately' : !a.original ? 'Preview only' : '',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (assets.length) heading('Assets', 'Visual references', data.get('references'))
  const overflow: [string, string][] = []
  for (let i = 0; i < refs.length;) {
    const cols = Math.min(3, refs.length - i)
    const w = (600 - 15 * (cols - 1)) / cols
    const row = refs.slice(i, i + cols).map((a) => {
      const focus = /^Detail: (\d{1,3})%, (\d{1,3})%, ([2-5])x$/im.exec(a.note)
      const custom = /^Role: (.{1,24})\n/i.exec(a.note)?.[1]
      const role =
        custom && !/logo|mark|official|required/i.test(custom) && a.role === 'Visual reference'
          ? custom
          : undefined
      const name = a.attachment || filename(a, a.priority - 1)
      const meta = [
        role && a.attachment ? '' : name,
        role ? caption(a).replace(/^Role: .{1,24}\n/i, '') : caption(a),
      ]
        .filter(Boolean)
        .join('\n')
      const lines = wrap(meta, w - 5, body, 12.6)
      const titles = wrap(a.title, w, display, 17.2, -0.602)
      if (lines.length > 11 || titles.length > 2)
        overflow.push([two(a.priority) + ' / ' + a.title, meta])
      return {
        a,
        titles: titles.slice(0, 2),
        lines: lines.slice(0, 11),
        role: role || a.role,
        focus:
          focus && Number(focus[1]) <= 100 && Number(focus[2]) <= 100
            ? focus.slice(1).map(Number)
            : undefined,
      }
    })
    const h = cols === 3 ? 236 : 280
    const block =
      h + Math.max(...row.map((r) => 70 + r.lines.length * 17.6 + 20 * (r.titles.length - 1)))
    ensure(block)
    row.forEach(({ a, titles, lines, role, focus }, j) => {
      const x = 40 + j * (w + 15)
      if (!images.has(a)) {
        rect(x, y, w, h, 10, panel)
        label('Missing file', x + 12, y + 26, w - 24)
      } else if (focus) {
        photo(a, x, y, w, h * 0.55, 8, true)
        photo(a, x, y + h * 0.55 + 6, w, h * 0.45 - 6, 8, false, focus)
        rect(x + 6, y + h - 25, 76, 19, 4, paper)
        label('Detail ×' + focus[2], x + 12, y + h - 12, 65, 8.5)
      } else photo(a, x, y, w, h, 10, cols === 1 || a.role === 'Reference sheet')
      label(two(a.priority) + '   /   ' + role, x, y + h + 30, w, 9.1)
      titles.forEach((s, k) => draw(s, x, y + h + 62 + k * 20, display, 17.2, ink, -0.602))
      lines.forEach((s, k) =>
        draw(s, x, y + h + 87 + (titles.length - 1) * 20 + k * 17.6, body, 12.6),
      )
    })
    y = Math.round(y + block + 42)
    i += cols
  }
  // A light paper crop can be composited on a light page without a white box.
  // Never darken transparent marks, light variants or artwork on a dark ground.
  function logoBlend(a: Item, bg: typeof ink) {
    if (
      a.cropped &&
      a.original === 'png' &&
      a.logoVariant !== 'Light' &&
      files.get(a.id)?.paperCrop &&
      Math.min(bg.red, bg.green, bg.blue) > 0.9
    )
      return BlendMode.Darken
  }
  for (const a of logos) {
    const name = a.attachment || filename(a, a.priority - 1)
    const note =
      caption(a) || 'Place the original unchanged. Preserve its proportions and lettering.'
    const lines = wrap(note, 380, body, 13.2)
    const titles = wrap(name, 380, display, 21, -0.735)
    const h = Math.max(161, 105 + 18.6 * Math.min(15, lines.length) + (titles.length - 1) * 24)
    ensure(h)
    rule(y)
    if (images.has(a)) {
      const bg = a.logoVariant === 'Light' || files.get(a.id)?.darkBacking ? line : color('#FBF7F1')
      rect(40, y + 28, 196, 126, 10, bg)
      const mark = images.get(a)!
      const height = Math.min(116.28, (178 * mark.height) / mark.width)
      photo(
        a,
        49,
        y + 33 + Math.round((116.28 - height) / 2),
        178,
        height,
        0,
        true,
        undefined,
        logoBlend(a, bg),
      )
    } else label('Missing logo', 40, y + 56, 196)
    label('Required logo' + (a.logoVariant ? ' / ' + a.logoVariant : ''), 260, y + 41, 380)
    titles.forEach((s, j) => draw(s, 259, y + 72 + 24 * j, display, 21, ink, -0.735))
    lines
      .slice(0, 15)
      .forEach((s, j) => draw(s, 260, y + 96 + (titles.length - 1) * 24 + j * 18.6, body, 13.2))
    if (lines.length > 15) overflow.push([a.title, note])
    const count = assets.filter((a) => a.attachment).length
    if (count && lines.length <= 15)
      draw(
        count === assets.length &&
          count > 1 &&
          assets.every((item) => item.original === 'png' && item.cropped)
          ? 'All ' +
              (['zero', 'one', 'two', 'three', 'four', 'five', 'six'][count] || count) +
              ' PNG crops are attached to this PDF.'
          : count + ' of ' + assets.length + ' files attached to this PDF.',
        260,
        y + h - 1,
        semi,
        11.7,
        ink,
      )
    y += h + 30
  }
  for (const [name, text] of overflow) paragraph(name, text)

  const { get, colors, fonts } = data
  const extras = [
    ['Reference guidance', assets.length ? '' : get('references')],
    ['Project requirements', data.other],
    ['Approved decisions', pub.decisions.join('\n')],
    ['Taken from references', (pub.learned ?? []).join('\n')],
    [
      'Direction · ' + p.direction + ' / ' + pub.origin,
      [pub.prefer && 'Favor · ' + pub.prefer, pub.avoid && 'Avoid · ' + pub.avoid]
        .filter(Boolean)
        .join('\n'),
    ],
    ['Workspace preferences · optional', pub.preferences],
  ]
  const check = get('final check') || pub.checks.join(' ')
  if (warnings.length || p.guidelines || extras.some(([, v]) => v) || check) {
    heading('Brand guidelines', 'Art direction', get('art direction'))
    // An uploaded study is an illustration, never a template for the document.
    const study = refs.find((a) => a.title === get('layout study') && images.has(a))
    const inset = /^Inset 4:5 · (\d+) px · (.+)$/.exec(get('layout study'))
    const leadFont = specimens.get(fonts[0]?.name),
      dateFont = specimens.get(fonts[1]?.name?.replace(/ Regular$/, ''))
    const [first, date, ...extraLines] = data.copy.join(' ').split(/(?<=[.!?]) /)
    const [kicker, ...rest] = first.split(' ')
    const headline = leadFont ? wrap(rest.join(' '), 136, leadFont, 20.815, -0.26) : []
    const hasInset =
      inset &&
      hero &&
      logos.length === 1 &&
      images.has(logos[0]) &&
      colors.length >= 4 &&
      leadFont &&
      dateFont &&
      /1080\s*[×x]\s*1350/.test(data.specs) &&
      Number(inset[1]) <= 120 &&
      date &&
      !extraLines.length &&
      headline.length > 0 &&
      headline.length <= 2 &&
      width(kicker, leadFont, 28.62, -0.286) < 145 &&
      width(date, dateFont, 8.846, -0.052) < 145
    if (study || hasInset) ensure(437)
    const top = y
    const side = !!(study || hasInset)
    const studyPage = sections.length
    if (study) {
      photo(study, 359, top + 7, 281, 351, 0, true)
      label('Layout study', 359, top + 389, 281)
      draw(short(study.title, 281), 359, top + 413)
    } else if (hasInset && hero && inset && leadFont && dateFont) {
      // Opt-in 1080 × 1350 paper study. Ordered palette: paper, ink, secondary, rule.
      const scale = 281 / 1080,
        m = Number(inset[1]) * scale,
        x = 359 + m
      const [bg, fg, , ruleColor] = colors.map((c) => color(c.hex))
      // Keep the study on its own pixel grid until the final PDF transform.
      const at = (px: number) => top + 7 + px * scale
      page.drawRectangle({ x: 359, y: 880 - at(1350), width: 281, height: 1350 * scale, color: bg })
      photo(hero, x, at(0) + m, 281 - 2 * m, 647 * scale, 0, false, [50, 100, 1])
      page.drawLine({
        start: { x, y: 880 - at(821) },
        end: { x: x + 156 * scale, y: 880 - at(821) },
        thickness: 2 * scale,
        color: ruleColor,
      })
      draw(kicker, x, at(955), leadFont, 110 * scale, fg, -1.1 * scale)
      headline.forEach((text, i) =>
        draw(text, x, at(1057 + i * 78), leadFont, 80 * scale, fg, -scale),
      )
      draw(date, x, at(1230), dateFont, 34 * scale, fg, -0.2 * scale)
      const mark = images.get(logos[0])!
      const box = 241 * scale
      const height = Math.min(158 * scale, (box * mark.height) / mark.width)
      photo(
        logos[0],
        640 - m - box,
        at(1061),
        box,
        height,
        0,
        true,
        undefined,
        logoBlend(logos[0], bg),
      )
      label('Layout study    /    4:5', 359, top + 389, 281, 9.4)
      draw(short(inset[2], 281, body, 12.5), 359, top + 413, body, 12.5)
    } else if (get('layout study'))
      extras.unshift(['Layout study · verify separately', get('layout study')])
    const left = side ? 281 : 600
    y += 19
    const more: [string, string][] = []
    for (const key of ['photography', 'composition']) {
      if (!get(key)) continue
      const lines = wrap(get(key), left, body, 13.65)
      if (y + lines.length * 19 + 28 > (side ? top + 420 : end)) {
        more.push([key, get(key)])
        continue
      }
      label(key, 40, y)
      lines.forEach((s, j) => draw(s, 40, y + 28 + j * 19, body, 13.65))
      y += 56 + lines.length * 19
    }
    if (fonts.length) {
      y += 8
      if (
        side &&
        y + fonts.reduce((h, f) => h + 42 + 18 * wrap(f.caption, left, body, 12.5).length, 0) + 10 >
          top + 425
      )
        y = top + 450
      ensure(65)
      label('Project typefaces', 40, y)
      y += 39
      fonts.forEach(({ name, caption }, i) => {
        const font = specimens.get(name.replace(/ Regular$/i, '')) ?? body
        const lines = wrap(caption, left, body, 12.5)
        const size = Math.min(i ? 20.5 : 30, left / width(name, font, 1))
        ensure(lines.length * 18 + 6)
        draw(name, i ? 40 : 39, y, font, size, ink, i ? -0.65 : -0.8)
        lines.forEach((s, j) => draw(s, 40, y + (i ? 23 : 24) + j * 18, body, 12.5))
        y += 42 + 18 * lines.length
      })
      y -= 13
    }
    if (side && sections.length === studyPage) y = Math.max(y, top + 437)
    for (let i = 0; i < colors.length; i += 4) {
      ensure(116)
      rule(y)
      label('Project palette', 40, y + 27)
      colors.slice(i, i + 4).forEach(({ name, hex }, j) => {
        const x = 40 + j * 153
        const swatch = color(hex)
        const dark = Math.max(swatch.red, swatch.green, swatch.blue) < 0.3
        rect(x, y + 43, 141, 34, 5, swatch, dark ? color('#49433E') : undefined)
        draw(name, x, y + 97, semi, Math.min(11.6, 140 / width(name, semi, 1)), ink)
        draw(hex, x, y + 114, body, 11.3)
      })
      y += 143
    }
    for (const [heading, s] of [...more, ...extras]) paragraph(heading, s)
    paragraph('Preflight', warnings.join('\n'))
    if (check) {
      const lines = wrap(check, 522, body, 11.8, -0.04)
      ensure(Math.min(90, lines.length * 16 - 16))
      draw('Final check', 40, y, bold, 11.8, ink)
      for (const s of lines) {
        ensure(0)
        draw(s, 118, y, body, 11.8, muted, -0.04)
        y += 16
      }
    }
  }
  const pages = doc.getPages()
  pages.forEach((pg, i) => {
    page = pg
    rule(827)
    const name = short(project, 245, semi, 11.6)
    draw(name, 40, 853, semi, 11.6, ink)
    const x = Math.max(112, 52 + Math.round(width(name, semi, 11.6)))
    if (medium) {
      draw('/', x, 853, body, 12)
      draw(short(medium.replace(/ post$/i, ''), 440 - x), x + 14, 853, body, 11.6)
    }
    draw(sections[i], 582 - width(sections[i], semi, 11.5), 853, semi, 11.5)
    const total = '/  ' + two(pages.length)
    const right = 640 - width(total, body, 11.5)
    draw(two(i + 1), right - 0.28 * 11.5 - width(two(i + 1), semi, 11.5), 853, semi, 11.5, ink)
    draw(total, right, 853, body, 11.5)
  })
  if (warnings.includes(glyphWarning))
    await doc.attach(new TextEncoder().encode(p.text), 'Brief.txt', { mimeType: 'text/plain' })
  return doc.save()
}
