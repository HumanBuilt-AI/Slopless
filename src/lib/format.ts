// Names the best way to make the piece, so an agent doesn't default to whatever it finds easiest.
// This is a hint from the wording of the task. The task itself always wins.
export type Format = 'code' | 'vector' | 'document' | 'image' | 'layered' | 'named' | 'open'

const choose =
  'Use code when it needs exact text, editing or clicking. Use a generated image when it needs texture, photography or a hand-drawn look. When it needs both, set real type over a generated image.'

const formats: Record<Format, { name: string; how: string }> = {
  code: {
    name: 'Code',
    how: 'People will read, click or resize this, so build it with real text and working controls. Use pictures inside it where they help.',
  },
  vector: {
    name: 'Vector file (SVG)',
    how: 'It has to stay sharp at any size, so draw clean, editable shapes.',
  },
  document: {
    name: 'Page layout with real type',
    how: 'The wording has to be exact and easy to edit, so set it as real text and export a print-ready PDF. Building the page in code is fine. Place pictures inside it where they help.',
  },
  image: {
    name: 'One finished image',
    how: 'This needs texture and hand-made character, so make it with an image generator. Do not build a web page or imitate it with HTML, CSS or SVG. Check every word in the result letter by letter. If the lettering keeps coming out wrong, set the words as real type over the image.',
  },
  layered: {
    name: 'Image with real type on top',
    how: 'Generate the artwork without any words and leave room for them. Then set the wording as real type over it, so it stays exact, and export one finished piece.',
  },
  named: {
    name: 'What the task asks for',
    how:
      'The task says how to make this, so follow it. For anything it leaves open, use this guide. ' +
      choose,
  },
  open: { name: 'Choose before you start', how: choose },
}

const quoted = /"[^"]*"|“[^”]*”/g

// An instruction such as "in React", "as a PNG" or "not a web page" settles it.
const named =
  /\b(?:as|in|into|using|via|with) (?:an? |one |a single |plain |pure )?(?:html|css|svg|react|next\.?js|vue|svelte|tailwind|code|figma|canva|photoshop|illustrator|png|jpe?g|webp|pdf|powerpoint|pptx)\b|\bas (?:an? |one |a single )?(?:\w+ )?(?:image|web ?page|website)\b|\b(?:one|single) (?:finished |flat )?image\b|\bgenerate (?:an? |the )?(?:\w+ )?image\b|\bimage[ -]generat(?:or|ion)\b|\b(?:not|no|without|don[’']t use) (?:an? |any )?(?:html|css|svg|code|image|web ?page|website)\b|\b(?:html|svg|png|jpe?g|pdf) (?:file|version|poster|sign|flyer|page|email)\b/i

// Only the part that names the piece counts: "poster for our app" is a poster.
const boundary =
  /[,.;:!?()\n]|\s[-–—]\s|(?<!-|\b(?:sign|log)[ -]?)\b(?:for|with|that|which|where|about|of|in|on|to|from|and|or|so|showing|saying|says|using|inspired|by|like|at|into)\b/i

// Order matters only within a phrase, where the last piece named is the head: "poster gallery" is a gallery.
const pieces: [Exclude<Format, 'named' | 'open'> | 'sign' | 'poster' | 'art', RegExp][] = [
  [
    'code',
    /\b(?:websites?|sites?|web ?pages?|pages?|homepages?|apps?|dashboards?|ui|interfaces?|screens?|forms?|settings|toolbars?|sidebars?|navbars?|navigation|buttons?|modals?|carousels?|components?|checkouts?|portfolios?|galler(?:y|ies)|(?:nav|navigation|mobile|dropdown|hamburger|side) menus?|editors?|makers?|generators?|builders?|e?-?mails?|newsletters?|blogs?|widgets?|sign[ -]?(?:up|in)|log[ -]?in)\b/gi,
  ],
  ['vector', /\b(?:logos?|logotypes?|wordmarks?|icons?|icon sets?|favicons?|monograms?)\b/gi],
  [
    'document',
    /\b(?:brochures?|leaflets?|booklets?|zines?|business cards?|letterheads?|menus?|resumes?|résumés?|reports?|invoices?|price lists?|programmes?)\b/gi,
  ],
  [
    'layered',
    /\b(?:flyers?|postcards?|packaging|(?:book|album|magazine) covers?|thumbnails?|insta+gram(?: feed)? (?:posts?|story|stories|ads?|carousels?)|social (?:posts?|graphics?|ads?)|ads?|invitations?)\b/gi,
  ],
  ['poster', /\b(?:posters?|billboards?)\b/gi],
  ['sign', /\b(?:signs?(?![ -]?(?:up|in|on|out|off)\b)|signage|murals?|chalkboards?)\b/gi],
  [
    'art',
    /\b(?:illustrations?|paintings?|drawings?|photos?|photographs?|mascots?|wallpapers?|textures?|collages?|stickers?|portraits?|(?:hero|background) images?)\b/gi,
  ],
]
const screens = pieces[0][1]

export function pieceFormat(task: string): Format {
  const words = task.replace(quoted, ' , ')
  if (named.test(words)) return 'named'
  // Moving pictures are neither a page nor a still.
  if (/\b(?:videos?|animat\w+|gifs?|motion|reels?)\b/i.test(words) && !words.match(screens))
    return 'open'
  for (const phrase of words.split(boundary)) {
    const found = pieces
      .flatMap(([kind, pattern]) =>
        [...phrase.matchAll(pattern)].map((m) => ({ kind, end: m.index + m[0].length })),
      )
      .sort((a, b) => b.end - a.end)[0]
    if (!found) continue
    if (found.kind === 'art') return words.match(screens) ? 'open' : 'image'
    if (found.kind !== 'sign' && found.kind !== 'poster') return found.kind
    // Image generators handle a few words well and a schedule badly.
    const copy = (task.match(quoted) ?? []).join(' ').split(/\s+/).filter(Boolean).length
    const wordy =
      copy > 12 ||
      /\b(?:schedule|line[ -]?up|price list|opening hours|agenda|full menu|event details|lots of text)\b/i.test(
        words,
      )
    if (wordy) return 'layered'
    return found.kind === 'sign' || copy ? 'image' : 'layered'
  }
  return 'open'
}

// Other connected apps can spend the user's credits, so an agent shouldn't pick one on its own.
const imageTools =
  '• For any image you generate, use your own built-in image generator. If you have none, offer Slopless’s generate_artwork tool if it is available, and wait for the user to approve the cost. Use another connected app to make images only when the user names it. If neither option works, say so and ask before going further.'

export function formatLines(task: string) {
  const { name, how } = formats[pieceFormat(task)]
  return [
    'Best format — ' + name,
    '• ' + how,
    '• If the task, the Direction or an approved decision says how to make it, do that instead.',
    imageTools,
    '• Check what you can make first. If you cannot make this format, say so before you start, name the closest version you can make, and ask before making it. Never swap formats without saying so.',
  ]
}
