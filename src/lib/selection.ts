import { type Direction, starters } from './directions'
import { isLogo, same, type Reference } from './model'
import { productPhotos, productTask, withoutName } from './product'

export const previewLimit = 6
export const selectionLimit = 12
// Room for a light version, a dark version and a symbol.
export const logoLimit = 3
export type Selection = {
  reference_ids?: string[]
  reference_titles?: string[]
  reference_mode?: 'only' | 'prefer'
  exclude_reference_ids?: string[]
  exclude_reference_titles?: string[]
  offset?: number
  limit?: number
}

export function referenceScope(refs: Reference[], project: string, direction: Direction) {
  const pinned = new Set(direction.picks.map((p) => p.id))
  return [
    ...refs.filter((r) => pinned.has(r.id) || (project && same(r.project, project))),
    ...starters.filter((r) => pinned.has(r.id)),
  ]
}

// Direction picks from elsewhere stay available, but they only join a brief by themselves
// when the project has no references of its own.
export function automaticScope(refs: Reference[], project: string, direction: Direction) {
  const scope = referenceScope(refs, project, direction)
  const own = scope.filter((r) => project && same(r.project, project))
  return own.length ? own : scope
}

const tokenize = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (t) =>
          t.length > 1 &&
          !/^(the|for|and|with|this|project|are|from|you|new|our|like|an|to|create|make|build|design|page|screen|site|website|my|of|in|is|on|by|it|use)$/.test(
            t,
          ),
      )
      .map((t) => (t.length > 4 ? t.replace(/s$/, '') : t)),
  )

// Reads "product 4", "product-4" and "product #4" as "product4". Prices, sizes and years stay apart.
const joinNumbers = (text: string, known: (name: string) => boolean = () => true) =>
  text.replace(
    /(?<![\p{L}\p{N}])(\p{L}{3,})[\s_-]+#?(\p{N}{1,3})(?![\p{L}\p{N}%]|[.,:]\p{N}|\s*[×x]\s*\p{N})/gu,
    (words, name: string, number: string) => (known(name + number) ? name + number : words),
  )

// Numbered titles such as "product1" also count as "product". The task keeps its exact words,
// so naming "product1" still finds that one photo. Short stems such as "mp4" stay whole.
const searchable = (text: string) => {
  const words = joinNumbers(text)
  return tokenize(
    words + ' ' + words.replace(/(?<![\p{L}\p{N}])(\p{L}{3,})\p{N}+(?![\p{L}\p{N}])/gu, '$1'),
  )
}

// A narrow shortcut for direct user commands. Arbitrary prose stays a search query.
function exactCommand(task: string, scope: Reference[]): Selection {
  const match = /^(?:please\s+)?(use only|only use|exclude|skip|avoid)\s+(.+)$/i.exec(task.trim())
  if (!match) return {}
  const raw = match[2].replace(/[.!]$/, '').trim()
  const name = raw.replace(/^["“](.*)["”]$/, '$1')
  const known = scope.some((r) => same(r.title, name) || r.id === name)
  if (!known && raw === name && !/^[\w]+-[\w-]*\d[\w-]*$/.test(name)) return {}
  const id = scope.some((r) => r.id === name)
  if (/only/i.test(match[1])) return id ? { reference_ids: [name] } : { reference_titles: [name] }
  return id ? { exclude_reference_ids: [name] } : { exclude_reference_titles: [name] }
}

function resolve(scope: Reference[], ids: string[] = [], titles: string[] = []) {
  const rows = ids.map((id) => {
    const found = scope.filter((r) => r.id === id)
    if (!found.length)
      throw Error('Reference ID unavailable in this project or direction: ' + JSON.stringify(id))
    if (found.length > 1) throw Error('Ambiguous reference ID ' + JSON.stringify(id))
    return found[0]
  })
  for (const title of titles) {
    const found = scope.filter((r) => same(r.title, title))
    if (!found.length)
      throw Error(
        'Reference title unavailable in this project or direction: ' + JSON.stringify(title),
      )
    if (found.length > 1)
      throw Error(
        'Ambiguous reference title ' +
          JSON.stringify(title) +
          '. Choose a reference ID from ' +
          JSON.stringify(found.map((r) => r.id)),
      )
    rows.push(found[0])
  }
  if (new Set(rows.map((r) => r.id)).size !== rows.length)
    throw Error('Use each reference once. Check for duplicate IDs and titles.')
  if (rows.length > selectionLimit)
    throw Error('Choose at most ' + selectionLimit + ' references at a time.')
  return rows
}

// Prefer evidence for a requested aspect that has not yet been covered.
// With a single aspect (or no aspect) keep the normal score order.
const aspects = [
  /\b(typography|typeface|lettering|font|type)\b/i,
  /\b(colou?rs?|palette|contrast|tones?)\b/i,
  /\b(grid|layout|composition|spacing|alignment)\b/i,
  /\b(photography|images?|imagery|photos?|illustration)\b/i,
]
function diversify<T extends { evidence: string }>(
  sorted: T[],
  task: string,
  count: number,
  covered: string,
) {
  let wanted = aspects.filter((a) => a.test(task))
  if (!count || wanted.length < 2) return sorted
  wanted = wanted.filter((a) => !a.test(covered))
  if (!wanted.length) return sorted
  const result: T[] = []
  for (const item of sorted) {
    if (wanted.some((a) => a.test(item.evidence))) {
      result.push(item)
      wanted = wanted.filter((a) => !a.test(item.evidence))
    }
    if (!wanted.length || result.length === count) break
  }
  return [...result, ...sorted.filter((row) => !result.includes(row))]
}

export function selectReferences(
  refs: Reference[],
  project: string,
  direction: Direction,
  task: string,
  analysis: boolean,
  options: Selection,
) {
  const scope = referenceScope(refs, project, direction)
  const command = exactCommand(task, scope)
  const choice =
    options.reference_ids?.length || options.reference_titles?.length ? options : command
  const skips =
    options.exclude_reference_ids?.length || options.exclude_reference_titles?.length
      ? options
      : command
  const requested = resolve(scope, choice.reference_ids, choice.reference_titles)
  const excluded = resolve(scope, skips.exclude_reference_ids, skips.exclude_reference_titles)
  const mode = options.reference_mode ?? (requested.length ? 'only' : 'prefer')
  if (mode === 'only' && !requested.length)
    throw Error('Choose at least one reference for only mode.')
  const blocked = new Set(excluded.map((r) => r.id))
  if (requested.some((r) => blocked.has(r.id)))
    throw Error('A requested reference is also excluded. Remove it from one list.')
  const eligible = scope.filter((r) => !blocked.has(r.id))
  const exact = new Set(requested.map((r) => r.id))
  // A marked logo joins every automatic brief for its project, beside the matches and not in place of one.
  const omitLogo =
    /\b(?:no|without|omit|skip|exclude|do not (?:add|include|use)) (?:the |our |a )?(?:brand )?(?:logo|wordmark)s?\b/i.test(
      task,
    )
  const wanted =
    /\b(primary|light|dark|secondary) (?:version|logo|wordmark)\b/i.exec(task)?.[1] ??
    (/\b(?:brand mark|icon only)\b/i.test(task) ? 'mark' : 'primary')
  const available = eligible.filter(
    (r) => isLogo(r, project) && !r.purpose?.inspirationOnly && !exact.has(r.id),
  )
  const preferred = available.filter((r) => r.logoVariant?.toLowerCase() === wanted.toLowerCase())
  const logos =
    mode === 'only' || omitLogo || requested.some((r) => isLogo(r, project))
      ? []
      : (preferred.length ? preferred : available)
          .sort((a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id))
          .slice(0, Math.min(logoLimit, selectionLimit - Math.max(requested.length, 3)))
  const separate = new Set([
    ...exact,
    ...eligible.filter((r) => isLogo(r, project)).map((r) => r.id),
  ])
  const picked = new Map(direction.picks.map((p) => [p.id, p.focus]))
  const byId = new Map(eligible.map((r) => [r.id, r]))
  const projectRefs = refs.filter((r) => project && same(r.project, project) && !blocked.has(r.id))
  const negative: string[] = []
  const query = withoutName(task).replace(
    /\b(?:avoid|without|exclude|skip|no|do not use)\s+([^,;.!?\n]+?)(?=\s+(?:for|but|instead|with)\b|[,;.!?\n]|$)/gi,
    (_, term: string) => {
      negative.push(term.trim())
      return ' '
    },
  )
  // Only a number that names a saved image counts as part of the name.
  const titles = new Set(eligible.flatMap((r) => [...tokenize(joinNumbers(r.title))]))
  const keys = tokenize(joinNumbers(query, (name) => titles.has(name.toLowerCase())))
  // Avoided traits may also appear in auto tags and observations.
  function scoring(r: Reference) {
    const positive = [...(r.purpose?.focus ?? []), r.purpose?.borrow ?? ''].join(' ')
    const avoid = tokenize(r.purpose?.avoid ?? '')
    const score = (str: string) =>
      [...searchable(str)].filter((t) => keys.has(t) && !avoid.has(t)).length
    return { score, positive }
  }
  const automatic = new Set(automaticScope(refs, project, direction).map((r) => r.id))
  const pins = (mode === 'only' ? [] : direction.picks.filter((p) => automatic.has(p.id)))
    .flatMap(({ id, focus }) => {
      const r = byId.get(id)
      if (!r || separate.has(id)) return []
      const { score, positive } = scoring(r)
      return [
        {
          r,
          points:
            score(positive) * 6 +
            score(focus.join(' ')) * 5 +
            score([r.note, ...r.tags, r.title, r.description].join(' ')),
        },
      ]
    })
    .sort((a, b) => b.points - a.points)

  const ranked = (mode === 'only' ? [] : projectRefs)
    .filter((r) => !separate.has(r.id))
    .map((r) => {
      const { score, positive } = scoring(r)
      const tags = r.tags.join(' ')
      const fields = [
        score(r.note),
        score(tags),
        score(r.title),
        score(r.description),
        score(positive),
      ]
      const points = fields[0] * 5 + fields[1] * 4 + fields[2] * 3 + fields[3] + fields[4] * 6
      const evidence = [positive, r.note, tags, r.title, r.description].join(' ')
      return { r, points, evidence, fields }
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        Number(b.r.starred) - Number(a.r.starred) ||
        b.r.created.localeCompare(a.r.created) ||
        a.r.id.localeCompare(b.r.id),
    )

  const relevant = ranked.filter((x) => x.points > 0 && !picked.has(x.r.id))
  const slots = Math.max(0, 3 - requested.length)
  const anchors = pins.slice(0, Math.max(0, slots - Number(relevant.length > 0)))
  const selected = [...requested, ...anchors.map((x) => x.r)]
  const covered = selected
    .flatMap((r) => [
      ...(picked.get(r.id) ?? []),
      ...(r.purpose?.focus ?? []),
      r.purpose?.borrow ?? '',
      r.note,
      ...r.tags,
      r.title,
      r.description,
    ])
    .join(' ')
  const count = slots - anchors.length
  const direct = diversify(relevant, query, count, covered).slice(0, count)
  const matched = [...selected, ...direct.map((x) => x.r)]
  // A launch needs every view of the product, whatever the photos are called. Naming one
  // numbered photo or choosing references by hand still means just those.
  const namedPhoto = (r: Reference) =>
    [...tokenize(joinNumbers(r.title))].some((t) => /^\p{L}{3,}\p{N}+$/u.test(t) && keys.has(t))
  const unwanted = negative.some((t) =>
    /^(?:(?:the|any|our) )?(?:products?|(?:product )?(?:photos?|images?|pictures?|shots?|photography)|packaging)$/i.test(
      t,
    ),
  )
  const isProductPhoto = productPhotos(refs, project)
  const photos =
    requested.length || unwanted || !productTask(query)
      ? []
      : ranked.map((x) => x.r).filter((r) => isProductPhoto(r) && !matched.includes(r))
  const views = ranked.some((x) => namedPhoto(x.r))
    ? []
    : photos.slice(0, Math.max(0, selectionLimit - matched.length - logos.length))
  const viewing = new Set(views.map((r) => r.id))
  const focused = [...matched, ...views, ...logos]
  const shown = new Set(focused.map((r) => r.id))
  const remaining = ranked.filter(({ r }) => !shown.has(r.id))
  const offset = options.offset ?? 0
  const limit = options.limit ?? previewLimit
  if (offset < 0 || !Number.isInteger(offset) || (offset > 0 && offset >= remaining.length))
    throw Error('This project preview page is unavailable. Start at offset 0.')
  if (!Number.isInteger(limit) || limit < 1 || limit > previewLimit)
    throw Error('Invalid preview page size.')
  const preview = remaining.slice(offset, offset + limit)
  const annotate = (r: Reference, candidate: boolean) => {
    const focus = picked.get(r.id)
    const starter = r.example && starters.some((s) => s.example === r.example && s.note === r.note)
    const fields = direct.find((row) => row.r.id === r.id)?.fields
    const sources = ['note', 'tags', 'title', 'observation', 'purpose'].filter(
      (_, i) => fields?.[i] && (i !== 3 || analysis),
    )
    const why = exact.has(r.id)
      ? 'Selected for this brief'
      : isLogo(r, project)
        ? 'Brand logo · ' + project
        : candidate
          ? 'Project preview · ' + project
          : focus
            ? direction.name
            : viewing.has(r.id)
              ? 'Product photo · ' + project
              : 'Project match · ' + project + (sources.length ? ' · ' + sources.join(', ') : '')
    return {
      ...r,
      note: starter ? '' : r.note,
      description: analysis ? r.description : '',
      colors: analysis ? r.colors : [],
      focus: r.purpose?.focus.length ? r.purpose.focus : (focus ?? []),
      reason:
        why +
        (focus?.length
          ? (r.purpose?.focus.length || r.purpose?.inspirationOnly
              ? ' · Direction focus '
              : ' · Borrow ') + focus.join(', ')
          : focus && !candidate
            ? ' · Selected reference'
            : ''),
    }
  }
  return {
    omitLogo,
    // Product photos beyond the most a brief can hold.
    photos_left_out: views.length ? photos.length - views.length : 0,
    matches: focused.map((r) => annotate(r, false)),
    project_candidates: preview.map(({ r }) => annotate(r, true)),
    project_count: refs.filter((r) => project && same(project, r.project)).length,
    candidate_count: remaining.length,
    offset,
    limit,
    next_offset: offset + limit < remaining.length ? offset + limit : null,
    reference_ids: requested.map((r) => r.id),
    reference_mode: mode,
    exclude_reference_ids: [...blocked],
    exclusions: negative,
  }
}
