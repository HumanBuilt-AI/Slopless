import { z } from 'zod'
import { Problem } from './model'
const art = z.object({
  data: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      artist_title: z.string().nullable(),
      image_id: z.string().nullable(),
      is_public_domain: z.boolean(),
    }),
  ),
})
export type Result = { title: string; author: string; image: string; source: string }
export async function searchArt(query: string) {
  const params = new URLSearchParams({
    q: query,
    'query[term][is_public_domain]': 'true',
    fields: 'id,title,artist_title,image_id,is_public_domain',
    limit: '24',
  })
  try {
    const response = await fetch('https://api.artic.edu/api/v1/artworks/search?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) throw Error('Search unavailable')
    const { data } = art.parse(await response.json())
    return data
      .flatMap((row) =>
        row.is_public_domain && row.image_id && /^[a-f0-9-]{36}$/i.test(row.image_id)
          ? [
              {
                title: row.title,
                author: row.artist_title || 'Artist unknown',
                image: '?artwork=' + row.id,
                source: 'https://www.artic.edu/artworks/' + row.id,
              },
            ]
          : [],
      )
      .slice(0, 12)
  } catch {
    throw new Problem(502, 'Couldn’t reach the museum. Try again or browse starter designs.')
  }
}

// Resolve an artwork ID through the museum and verify its status before fetching any image.
// Only fixed museum hosts are allowed. User-supplied source URLs remain attribution only.
export async function artwork(id: string) {
  try {
    const record = await fetch(
      'https://api.artic.edu/api/v1/artworks/' + id + '?fields=image_id,is_public_domain',
      { redirect: 'error', signal: AbortSignal.timeout(10000), next: { revalidate: 3600 } },
    )
    if (!record.ok) throw Error()
    const { data } = z
      .object({
        data: z.object({
          is_public_domain: z.literal(true),
          image_id: z.string().regex(/^[a-f0-9-]{36}$/i),
        }),
      })
      .parse(await record.json())
    const image = await fetch(
      'https://www.artic.edu/iiif/2/' + data.image_id + '/full/843,/0/default.jpg',
      { redirect: 'error', signal: AbortSignal.timeout(12000) },
    )
    if (
      !image.ok ||
      image.headers.get('content-type') !== 'image/jpeg' ||
      Number(image.headers.get('content-length')) > 4194304
    )
      throw Error()
    const bytes = await image.arrayBuffer()
    if (bytes.byteLength > 4194304) throw Error()
    return new Response(bytes, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' },
    })
  } catch {
    throw new Problem(502, 'Artwork unavailable.')
  }
}
