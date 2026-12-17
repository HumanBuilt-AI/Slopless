import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { designFeed, designPreview } from '../src/lib/feed'
import { initialSettings, starters } from '../src/lib/directions'
import { recommend, type FeedItem } from '../src/lib/recommendations'

test('ranking uses the chosen direction, keeps newest ties, and excludes saved sources', () => {
  const direction = initialSettings().directions[0]
  const items: FeedItem[] = [
    'Minimal',
    'Photographic',
    'Typography',
    'Editorial',
    'Typographic',
    'Fashion',
  ].map((tag, i) => ({
    title: 'Work ' + i,
    tags: [tag],
    author: 'Siteinspire',
    source: 'https://www.siteinspire.com/website/' + i + '-work',
    image: '?preview=' + i,
    published: i,
  }))
  const saved = {
    ...starters[0],
    id: 'my-reference',
    source: items[5].source + '/?share=1',
    tags: ['Minimal'],
  }
  const order = () => recommend(items, [saved], direction).ranked.map((r) => r.item.tags[0])
  assert.deepEqual(order(), ['Typographic', 'Editorial', 'Typography', 'Photographic', 'Minimal'])
  assert.equal(recommend(items, [saved], direction).hasPreferences, false)
  direction.prefer = 'Clean editorial layouts'
  direction.picks = [{ id: 'starter-forma', focus: ['Typography'] }]
  direction.avoid = 'Editorial'
  assert.deepEqual(order(), ['Minimal', 'Typographic', 'Typography', 'Photographic', 'Editorial'])
  assert.equal(recommend(items, [saved], direction).ranked[0].match, 'Minimal')
  assert.equal(recommend(items, [saved]).ranked[0].item, items[4])
  direction.prefer = ''
  direction.picks = [{ id: saved.id, focus: [] }]
  assert.equal(order()[0], 'Minimal')
})

test('a heavily tagged publisher leaves room for other sources without promoting avoided styles', () => {
  const items = Array.from({ length: 7 }, (_, i) => ({
    source: 'https://example.org/' + i,
    image: '?preview=' + i,
    title: 'Work ' + i,
    published: i,
    author: i < 5 ? 'Siteinspire' : 'Awwwards',
    tags: i < 5 ? ['Minimal', 'Portfolio'] : i === 5 ? ['Portfolio'] : ['Motion'],
  }))
  const direction = {
    ...initialSettings().directions[0],
    prefer: 'Minimal portfolio',
    avoid: 'Motion',
  }
  const { ranked } = recommend(items, [], direction)
  assert.equal(ranked[3].item, items[5])
  assert.equal(ranked.at(-1)?.item, items[6])
  assert.equal(new Set(ranked.map((r) => r.item.source)).size, items.length)
})

const url = 'https://www.awwwards.com/awards/submissions/2026/12/preview.png'
const piece = (src: string, slug = 'atlas') =>
  '<item><title><![CDATA[Atlas &#39;26 &amp; Co]]></title>' +
  '<link>https://www.awwwards.com/sites/' +
  slug +
  '</link><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate>' +
  '<description><![CDATA[<img src="' +
  src +
  '"/>A portfolio for an architecture studio.]]></description></item>'
const rss = (items: string) => new Response('<rss><channel>' + items + '</channel></rss>')

test('only validated feed entries resolve to normalized previews, even with one source down', async (t) => {
  const png = await sharp({ create: { width: 50, height: 30, channels: 3, background: 'white' } })
    .png()
    .toBuffer()
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    requests.push(input)
    assert.equal(init.redirect, 'error')
    if (input === 'https://www.awwwards.com/feed/')
      return rss(
        piece(url) +
          piece(url) +
          piece('https://other.invalid/preview.png', 'spoof') +
          piece(url, '../escape'),
      )
    if (input === 'https://www.siteinspire.com/websites/feed')
      return rss(
        '<item><title><![CDATA[Paper]]></title><link>https://www.siteinspire.com/website/123-paper</link>' +
          '<category domain="test">Art &amp; Culture</category><pubDate>2026-12-13</pubDate>' +
          '<media:content url="https://r2.siteinspire.com/cdn-cgi/image/width=1600/test.jpg"/></item>',
      )
    if (input === url)
      return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } })
    throw Error('offline')
  })
  const { items, unavailable } = await designFeed()
  assert.deepEqual(unavailable, ['One Page Love'])
  assert.equal(items.length, 2)
  assert.equal(items[0].title, "Atlas '26 & Co")
  assert.ok(items[0].tags.includes('Portfolio'))
  assert.deepEqual(items[1].tags, ['Art & Culture'])
  assert.equal(JSON.stringify(items).includes(url), false)
  await assert.rejects(designPreview('https://other.invalid/test.jpg'), /Invalid preview/)
  assert.equal(requests.length, 3)
  await assert.rejects(designPreview('awwwards-' + 'a'.repeat(24)), /unavailable/)
  const image = await designPreview(items[0].image.split('=')[1])
  assert.equal(image.headers.get('Content-Type'), 'image/jpeg')
  assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format, 'jpeg')
  assert.deepEqual(
    requests.filter((s) => !s.endsWith('/feed/') && !s.endsWith('/feed')),
    [url],
  )
})

test('One Page Love uses the embedded preview and fails closed for invalid media and oversized feeds', async (t) => {
  let oversize = false
  const src =
    'https://assets.onepagelove.com/cdn-cgi/image/width=1200/wp-content/uploads/2026/12/desk.jpg'
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    if (input === src)
      return new Response('not an image', { headers: { 'Content-Type': 'text/html' } })
    if (input !== 'https://onepagelove.com/feed')
      return new Response('unavailable', { status: 503 })
    return rss(
      '<item><title>Website Inspiration: Desk</title><pubDate>2026-12-11</pubDate>' +
        '<link>https://onepagelove.com/desk</link><category><![CDATA[Minimal]]></category>' +
        '<content:encoded><![CDATA[<img src="' +
        src +
        '"/>]]></content:encoded></item>' +
        (oversize ? 'a'.repeat(524288) : ''),
    )
  })
  const { items } = await designFeed()
  assert.equal(items[0].title, 'Desk')
  assert.deepEqual(items[0].tags, ['Minimal'])
  await assert.rejects(designPreview(items[0].image.split('=')[1]), /unavailable/)
  oversize = true
  await assert.rejects(designFeed(), /Couldn’t load/)
})
