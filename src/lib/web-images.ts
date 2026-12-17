import sharp from 'sharp'
import { z } from 'zod'
import { Problem } from './model'
import type { Result } from './discovery'

const input = z.object({
  query: z.string().trim().min(1).max(100),
  scope: z.enum(['Google Images', 'Mobbin', 'Cosmos']),
})
const host = { 'Google Images': '', Mobbin: 'mobbin.com', Cosmos: 'cosmos.so' }
const preview =
  /^(?:https:\/\/serpapi\.com\/searches\/[a-f0-9]{24}\/images\/[a-f0-9]{32,160}\.jpe?g|https:\/\/encrypted-tbn[0-3]\.gstatic\.com\/images\?q=tbn:[a-zA-Z0-9_:%=&.+-]{8,1500})$/
const row = z.object({
  link: z.string().max(1000),
  title: z.string(),
  thumbnail: z.string().regex(preview),
})

export async function searchImages(body: unknown) {
  const { query, scope } = input.parse(body)
  const domain = host[scope]
  const key = process.env.SERPAPI_API_KEY
  if (!key) throw new Problem(503, 'Web search needs a SerpApi key on this server.')
  const params = new URLSearchParams({
    engine: 'google_images',
    api_key: key,
    safe: 'active',
    hl: 'en',
    gl: 'us',
    q: domain ? 'site:' + domain + ' ' + query : query,
  })
  try {
    const response = await fetch('https://serpapi.com/search.json?' + params, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (response.status === 429)
      throw new Problem(429, 'SerpApi search limit reached. Check your quota or try later.')
    if (response.status === 401 || response.status === 403)
      throw new Problem(503, 'SerpApi rejected the server key. Check your account settings.')
    if (!response.ok) throw Error()
    const data = await response.json()
    if (
      data.search_information?.images_results_state === 'Fully empty' ||
      /hasn.t returned any results/i.test(data.error || '')
    )
      return []
    if (!Array.isArray(data.images_results)) throw Error()
    const results: Result[] = []
    const seen = new Set<string>()
    for (const raw of data.images_results) {
      const parsed = row.safeParse(raw)
      if (!parsed.success) continue
      const { link, title, thumbnail } = parsed.data
      if (seen.has(thumbnail) || !URL.canParse(link)) continue
      const url = new URL(link)
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue
      if (domain && url.hostname !== domain && !url.hostname.endsWith('.' + domain)) continue
      seen.add(thumbnail)
      results.push({
        title: title.trim().slice(0, 100) || url.hostname,
        source: link,
        author: url.hostname.replace(/^www\./, ''),
        image: '?webPreview=' + encodeURIComponent(thumbnail),
      })
      if (results.length === 24) break
    }
    return results
  } catch (error) {
    if (error instanceof Problem) throw error
    throw new Problem(502, 'Image search unavailable. Try again in a moment.')
  }
}

// Only fetch provider-hosted previews. Publisher URLs are attribution only.
export async function webPreview(value: unknown) {
  const url = z.string().regex(preview).parse(value)
  try {
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) })
    if (
      !res.ok ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(
        res.headers.get('content-type')?.split(';')[0] || '',
      ) ||
      !res.body
    )
      throw Error()
    const chunks: Uint8Array[] = []
    let size = 0
    const reader = res.body.getReader()
    while (true) {
      const { done, value: chunk } = await reader.read()
      if (done) break
      size += chunk.length
      if (size > 4194304) {
        await reader.cancel()
        throw Error()
      }
      chunks.push(chunk)
    }
    return new Response(
      new Uint8Array(
        await sharp(Buffer.concat(chunks), { limitInputPixels: 4000000 })
          .rotate()
          .flatten({ background: '#fff' })
          .jpeg({ quality: 94 })
          .toBuffer(),
      ),
      { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } },
    )
  } catch {
    throw new Problem(502, 'Preview unavailable.')
  }
}
