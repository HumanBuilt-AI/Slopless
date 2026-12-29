import type { Reference } from './model'

// Launching an event, a team or a website is not launching a product.
const launch =
  /\b(?:(?:re)?launch(?:es|ed|ing)?|unveil(?:s|ed|ing)?|pre-?orders?)\b(?! (?:(?:a|an|the|our|my|your|this) )?(?:new )?(?:part(?:y|ies)|events?|nights?|teams?|web ?sites?|sites?|blogs?|newsletters?|podcasts?)\b)/i
const product =
  /\bproducts?\b(?! (?:design(?:ers?)?|manage(?:rs?|ment)|teams?|owners?|roadmaps?|analytics|hunt|strategy|research)\b)/i
export const productTask = (task: string) => launch.test(task) || product.test(task)

const nameLine =
  /^[\s*•-]*(?:\[(?:social|web|print)\]\s*)?\**product name\**\s*:\**[ \t]*(\S.*?)[\s*]*$/im
const unquoted = (value: string) => value.replace(/^["“](.*)["”]$/, '$1').trim()
export const nameField = 'Product name: '
// The name line answers a question. Its words must not pick references.
export const withoutName = (task: string) => task.replace(nameLine, '')
export function givenName(task: string, guidelines: string) {
  const found = nameLine.exec(task) ?? nameLine.exec(guidelines)
  return found ? unquoted(found[1]) : ''
}

const bare = (value: string) =>
  value
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
// "Introducing SŌMA One" and "the launch of the Aura Ring" already name the product.
// The project's own name on its own is the brand, so it does not count.
export function namesProduct(task: string, project: string) {
  // Only the verbs ignore capitals. A name has to start with one.
  const after =
    /\b(?:[Ll]aunch(?:es|ing)?(?: of| for)?|[Ii]ntroduc(?:es?|ing)|[Uu]nveil(?:s|ing)?|[Aa]nnounc(?:es?|ing)|[Pp]re-?orders?(?: of| for)?|[Cc]alled|[Nn]amed|[Mm]eet)\s+(?:(?:the|our|a|an|new|all-new)\s+)*["“]?(\p{Lu}[^\s,.;:!?"”]*(?:\s+[\p{Lu}\p{N}][^\s,.;:!?"”]*)*)/gu
  for (const [, name] of task.matchAll(after)) {
    const rest = bare(name).replace(bare(project), '')
    if (rest && !/^(?:instagram|facebook|linkedin|tiktok)(?:post|story|reel|ad)?$/.test(rest))
      return true
  }
  return false
}

const words = (value: string) => value.replace(/[_-]+/g, ' ').replace(/(\p{L})(\p{N})/gu, '$1 $2')
const label =
  /\b(?:products?|packaging|pack ?shots?|box shots?)\b(?! (?:pages?|screens?|sites?|ui|cards?|grids?|lists?|dashboards?|tours?|design(?:ers?)?)\b)/i
const picture =
  /\b(?:product (?:photo(?:s|graphs?|graphy)?|shots?|images?|renders?)|(?:photo|shot|image|render) of (?:the|our) product|packaging|pack ?shots?|box shots?)\b/i
const notProduct =
  /\b(?:logos?|logotypes?|wordmarks?|brand ?marks?|icons?|guidelines?|guide|pages?|screens?|(?:web)?sites?|homepage|dashboards?|mood ?boards?)\b/i
// "Coca-Cola-Cherry" beside a marked "Coca-Cola-Logo" is one of the brand's own products.
function brandNames(refs: Reference[], project: string) {
  const logos = refs.filter((r) => r.logo && r.project.toLowerCase() === project.toLowerCase())
  return [
    project,
    ...logos.map((r) => r.title.replace(/[\s_-]*\b(?:logo|logotype|wordmark)\b.*$/i, '')),
  ]
    .map((name) => words(name).trim().toLowerCase())
    .filter((name) => name.length > 2)
}
export function productPhotos(refs: Reference[], project: string) {
  const brands = brandNames(refs, project)
  return (r: Reference) => {
    if (r.logo || r.purpose?.inspirationOnly || /\bproducts?\b/i.test(r.purpose?.avoid ?? ''))
      return false
    const title = words(r.title).trim().toLowerCase()
    return (
      [r.title, r.file ?? '', ...r.tags].some((s) => label.test(words(s))) ||
      [r.note, r.description].some((s) => picture.test(words(s))) ||
      (!notProduct.test(title) && brands.some((name) => title.startsWith(name + ' ')))
    )
  }
}
