import type { Result } from './discovery'
import { type Direction, starters } from './directions'
import type { Reference } from './model'

export type FeedItem = Result & { tags: string[]; published: number }
export type Feed = { items: FeedItem[]; unavailable: string[] }

function terms(text: string) {
  const normalized = text
    .toLowerCase()
    .replace(/\b(?:typographic|typefaces?|type|fonts?|lettering)\b/g, 'typography')
    .replace(/\b(?:minimalist|clean|minimalism)\b/g, 'minimal')
    .replace(/\b(?:photographs?|photographers?|photos?|imagery)\b/g, 'photography')
    .replace(/\b(?:brands?|branding)\b/g, 'branding')
    .replace(/\b(?:animated|animations?|motion)\b/g, 'animation')
    .replace(/\b(?:shops?|e-commerce|ecommerce)\b/g, 'ecommerce')
    .replace(/\bcolours?\b/g, 'color')
  return new Set(
    (normalized.match(/[\p{L}\p{N}]+/gu) ?? [])
      .filter(
        (s) =>
          s.length > 1 &&
          !/^(and|or|the|with|for|to|of|in|on|by|use|website|site|design|page|no|avoid)$/.test(s),
      )
      .map((s) => (s.length > 4 ? s.replace(/s$/, '') : s)),
  )
}

// Runs in the browser. Only references explicitly picked for this direction affect its ranking.
export function recommend(items: FeedItem[], references: Reference[], direction?: Direction) {
  const prefer = terms(direction?.prefer ?? '')
  const avoid = terms(direction?.avoid ?? '')
  const selected = new Map([...references, ...starters].map((ref) => [ref.id, ref]))
  const picked = terms(
    (direction?.picks ?? [])
      .flatMap(({ id, focus }) => [...focus, ...(selected.get(id)?.tags ?? [])])
      .join(' '),
  )
  const saved = new Set(references.map((r) => r.source.split(/[?#]/)[0].replace(/\/$/, '')))
  const hasPreferences = prefer.size + avoid.size + picked.size > 0
  const ranked = items
    .filter((item) => !saved.has(item.source.replace(/\/$/, '')))
    .map((item) => {
      const labels = [...item.tags, item.title]
      const words = [...terms(labels.join(' '))]
      const negative = words.some((word) => avoid.has(word))
      const matched = words.filter((word) => prefer.has(word) || picked.has(word))
      const score = negative
        ? -1
        : matched.reduce((sum, word) => sum + (prefer.has(word) ? 2 : 1), 0)
      const match =
        score > 0
          ? item.tags
              .filter((tag) => {
                const tokens = terms(tag)
                return matched.some((word) => tokens.has(word))
              })
              .slice(0, 2)
              .join(' · ')
          : undefined
      return { item, score, match }
    })
  ranked.sort((a, b) => b.score - a.score || b.item.published - a.item.published)
  // Richly tagged galleries can otherwise occupy every slot. Break long runs
  // with the next matching publisher, then a recent site, never an avoided one.
  if (hasPreferences) {
    for (let i = 3; i < ranked.length && ranked[i].score >= 0; i++) {
      const publisher = ranked[i].item.author
      if (!ranked.slice(i - 3, i).every((r) => r.item.author === publisher)) continue
      const other = ranked.findIndex((r, j) => j > i && r.item.author !== publisher && r.score >= 0)
      if (other < 0) break
      ranked.splice(i, 0, ...ranked.splice(other, 1))
    }
  }
  return { ranked, hasPreferences }
}
