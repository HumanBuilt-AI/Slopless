import { createHash } from 'node:crypto'
import { DomUtils, parseDocument } from 'htmlparser2'
import sharp from 'sharp'
import { Problem } from './model'
import type { FeedItem, Feed } from './recommendations'

const publishers = [
  {
    id: 'awwwards',
    name: 'Awwwards',
    feed: 'https://www.awwwards.com/feed/',
    link: /^https:\/\/www\.awwwards\.com\/sites\/[\w-]+\/?$/,
    image:
      /^https:\/\/www\.awwwards\.com\/awards\/submissions\/\d{4}\/\d\d\/[\w-]+\.(?:png|jpe?g)$/i,
  },
  {
    id: 'siteinspire',
    name: 'Siteinspire',
    feed: 'https://www.siteinspire.com/websites/feed',
    link: /^https:\/\/www\.siteinspire\.com\/website\/\d+-[\w-]+\/?$/,
    image: /^https:\/\/r2\.siteinspire\.com\/cdn-cgi\/image\/[\w,=-]+\/[\w-]+\.jpg$/i,
  },
  {
    id: 'opl',
    name: 'One Page Love',
    feed: 'https://onepagelove.com/feed',
    link: /^https:\/\/onepagelove\.com\/[\w-]+\/?$/,
    image:
      /^https:\/\/assets\.onepagelove\.com\/cdn-cgi\/image\/[\w,=-]+\/wp-content\/uploads\/\d{4}\/\d\d\/[\w-]+\.(?:png|jpe?g)$/i,
  },
]

// Bound decoded bytes even for chunked or compressed responses.
async function read(res: Response, limit: number) {
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > limit) {
    await res.body?.cancel()
    throw Error('Invalid response')
  }
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = res.body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw Error('Response too large')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

async function entries(publisher: (typeof publishers)[number]) {
  const res = await fetch(publisher.feed, {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    next: { revalidate: publisher.id === 'siteinspire' ? 7200 : 3600 },
  })
  const xml = (await read(res, 512 * 1024)).toString()
  const doc = parseDocument(xml, { xmlMode: true })
  const { getElementsByTagName: elements, textContent } = DomUtils
  return elements('item', doc, true, 80).flatMap((node) => {
    const fields = (name: string) => elements(name, node.children, false)
    const value = (name: string) => textContent(fields(name)).trim()
    const title = textContent(parseDocument(value('title')))
      .trim()
      .replace(/^Website Inspiration:\s*/i, '')
      .slice(0, 100)
    const source = value('link')
    const published = Date.parse(value('pubDate'))
    const html = parseDocument(value('content:encoded') || value('description'))
    const url = fields('media:content')[0]?.attribs.url || elements('img', html)[0]?.attribs.src
    if (
      !title ||
      !Number.isFinite(published) ||
      !publisher.link.test(source) ||
      !url ||
      !publisher.image.test(url)
    )
      return []

    const tags = fields('category')
      .map((el) => textContent(el).trim())
      .filter((t) => t.length && t.length <= 40 && !t.includes(',') && t !== 'Inspiration')
      .slice(0, 12)
    // Awwwards publishes short descriptions rather than categories. Keep only design topics.
    if (publisher.id === 'awwwards') {
      const description = title + ' ' + textContent(html)
      for (const topic of [
        'Portfolio',
        'Folio',
        'Brand',
        'Branding',
        'Studio',
        'Editorial',
        'Illustration',
        'Photography',
        'Architecture',
        'Fashion',
        'Animation',
        'Typography',
        'E-commerce',
        'Interactive',
        'Motion',
        '3D',
      ]) {
        if (new RegExp('\\b' + topic + '\\b', 'i').test(description))
          tags.push(topic === 'Folio' ? 'Portfolio' : topic)
      }
    }
    const key = createHash('sha256').update(url).digest('hex').slice(0, 24)
    const image = '?preview=' + publisher.id + '-' + key
    return [
      {
        url,
        item: { title, source, image, published, tags: [...new Set(tags)], author: publisher.name },
      },
    ]
  })
}

export async function designFeed(): Promise<Feed> {
  const results = await Promise.allSettled(publishers.map(entries))
  const items = new Map<string, FeedItem>()
  const unavailable: string[] = []
  results.forEach((result, i) => {
    if (result.status === 'rejected' || !result.value.length) unavailable.push(publishers[i].name)
    else for (const { item } of result.value) items.set(item.source, item)
  })
  if (!items.size)
    throw new Problem(502, 'Couldn’t load the design feeds. Try again or browse starter designs.')
  return { items: [...items.values()], unavailable }
}

// A client can only request an image from a current, allowlisted feed entry.
export async function designPreview(key: string) {
  const publisher = publishers.find((p) => key.startsWith(p.id + '-'))
  if (!publisher || !/^[a-z]+-[0-9a-f]{24}$/.test(key)) throw new Problem(400, 'Invalid preview.')
  try {
    const entry = (await entries(publisher)).find(({ item }) => item.image === '?preview=' + key)
    if (!entry) throw Error()
    const res = await fetch(entry.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
    if (!/^image\/(jpeg|png|webp)$/i.test(res.headers.get('content-type')?.split(';')[0] || '')) {
      await res.body?.cancel()
      throw Error()
    }
    const image = sharp(await read(res, 8 * 1024 * 1024), { limitInputPixels: 24_000_000 })
    const meta = await image.metadata()
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages && meta.pages > 1))
      throw Error()
    const bytes = await image
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' })
      .jpeg({ quality: 88 })
      .toBuffer()
    return new Response(new Uint8Array(bytes), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' },
    })
  } catch {
    throw new Problem(502, 'Design preview unavailable.')
  }
}
