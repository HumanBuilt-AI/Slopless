import test from 'node:test'
import assert from 'node:assert/strict'
import { searchImages, webPreview } from '../src/lib/web-images'

test('web search restricts sources, removes duplicates and only returns safe preview paths', async (t) => {
  const previous = process.env.SERPAPI_API_KEY
  process.env.SERPAPI_API_KEY = 'fixture'
  t.after(() => {
    if (previous === undefined) delete process.env.SERPAPI_API_KEY
    else process.env.SERPAPI_API_KEY = previous
  })
  const thumbnail = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ABC1234567&usqp=CAU'
  const link = 'https://www.cosmos.so/example'
  const mock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(new URL(url).searchParams.get('q'), 'site:cosmos.so editorial')
    return Response.json({
      images_results: [
        { title: 'Wrong', link: 'https://cosmos.so.example.org/', thumbnail },
        { title: 'Invalid', link, thumbnail: 'https://example.org/image' },
        { title: 'Editorial', link, thumbnail },
        { title: 'Copy', link, thumbnail },
      ],
    })
  })
  await assert.rejects(webPreview('https://example.org/image'))
  assert.equal(mock.mock.callCount(), 0)
  assert.deepEqual(await searchImages({ query: 'editorial', scope: 'Cosmos' }), [
    {
      title: 'Editorial',
      source: link,
      author: 'cosmos.so',
      image: '?webPreview=' + encodeURIComponent(thumbnail),
    },
  ])
  mock.mock.mockImplementation(async () => new Response(null, { status: 429 }))
  await assert.rejects(searchImages({ query: 'branding', scope: 'Google Images' }), /limit reached/)
})
