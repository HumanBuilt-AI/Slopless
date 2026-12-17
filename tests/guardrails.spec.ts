import { test, expect } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { capture } from '../scripts/capture'
import { reviewPlan } from '../src/mcp/review'

test('render evidence survives HTTP, detects a template and clears only on a fresh capture', async ({
  page,
  request,
  baseURL,
}) => {
  const headers = { 'X-Slopless': '1' }
  const response = await request.post('/api/library', {
    headers,
    data: { action: 'key', mode: 'create' },
  })
  expect(response.ok()).toBeTruthy()
  const { key } = await response.json()
  const client = new Client({ name: 'render-test', version: '1' })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', baseURL), {
        requestInit: { headers: { authorization: 'Bearer ' + key } },
      }),
    )
    const task = 'Review this landing page'
    // Even an agent claiming that every manual check passed cannot clear measured issues.
    const evidence = reviewPlan(task).map(({ id }) => ({
      id,
      status: 'pass',
      observation: 'Test assertion for ' + id,
    }))
    const check = async (args: Record<string, unknown>) =>
      CallToolResultSchema.parse(
        await client.callTool({
          name: 'review_design',
          arguments: { task, revision: 'one', evidence, ...args },
        }),
      )
    const cards =
      '<section>' +
      '<article><svg width="24" height="24"></svg><h2>Services</h2><p>Details</p></article>'.repeat(
        3,
      ) +
      '</section>'
    await page.setContent(`<style>
      section {display:grid;grid-template-columns:repeat(3,1fr)}
      header{text-align:center}span{display:inline-block;padding:4px 16px;border-radius:99px}
      h1,h2{font-size:26px;font-weight:700}article{background:linear-gradient(white,gray);box-shadow:1px 3px gray}
      @media(max-width:600px){section{display:block}header{min-width:500px}}
      </style><main><header><span>New</span><h1>Elevate your work</h1>
      <p>Unlock your potential with seamless tools</p><button>Start</button><button>Learn</button></header>
      ${cards}${cards}<p hidden>Lorem ipsum</p><form><p>Private sample</p><input value="secret"></form></main>`)
    const widths = [1440, 390]
    const captureBoth = async () => {
      const shots = []
      for (const width of widths) {
        await page.setViewportSize({ width, height: 844 })
        shots.push(await capture(page))
      }
      return shots
    }
    const shots = await captureBoth()
    expect(shots[0].measurements).toMatchObject({
      pillHero: true,
      iconCards: 6,
      equalGrids: 2,
      flatHeadings: true,
    })
    expect(shots[1].measurements.overflow).toBeGreaterThan(0)
    expect(JSON.stringify(shots[0].measurements)).not.toMatch(/Lorem|secret|Private/)
    const first = await check({ captures: shots })
    expect(first.isError).toBeFalsy()
    expect(first.structuredContent).toMatchObject({
      status: 'issues',
      audit: {
        findings: expect.arrayContaining(
          ['hero', 'rhythm', 'cards', 'effects', 'type', 'copy', 'overflow'].map((rule) =>
            expect.objectContaining({ rule }),
          ),
        ),
      },
    })
    expect(JSON.stringify(first)).not.toContain('Elevate your work')
    const recheck = { revision: 'two', previous: first.structuredContent!.snapshot }
    expect((await check(recheck)).isError).toBeTruthy()
    expect((await check({ ...recheck, captures: shots.slice(0, 1) })).isError).toBeTruthy()
    await page.setContent(
      '<main><h1>Print shipping labels</h1><p>Pick an order to print a label.</p></main>',
    )
    const fixed = await check({ ...recheck, captures: await captureBoth() })
    expect(fixed.structuredContent).toMatchObject({
      status: 'checked',
      audit: { findings: [], removed: expect.arrayContaining([{ width: 390, rule: 'overflow' }]) },
    })
  } finally {
    await client.close()
    await request.post('/api/library', { headers, data: { action: 'key', mode: 'revoke' } })
  }
})
