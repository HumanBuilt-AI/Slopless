import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { capture } from './capture'

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      task: { type: 'string' },
      input: { type: 'string' },
      strict: { type: 'boolean' },
      ready: { type: 'string' },
    },
  })
  if (positionals.length !== 1) throw Error('Supply one trusted local preview URL.')
  const url = new URL(positionals[0])
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error('Use a local HTTP preview without credentials.')
  const args = values.input ? JSON.parse(await readFile(values.input, 'utf8')) : {}
  const task = values.task ?? args.task
  if (!task) throw Error('Supply --task or a review JSON file with --input.')
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'chrome' })
  const captures = []
  try {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport, serviceWorkers: 'block' })
      const response = await page.goto(url.href)
      if (!response?.ok() || new URL(page.url()).origin !== url.origin)
        throw Error('The preview did not load at the requested origin.')
      if (values.ready) await page.locator(values.ready).first().waitFor({ state: 'visible' })
      captures.push(await capture(page))
      await page.close()
    }
  } finally {
    await browser.close()
  }
  // Use the actual local MCP transport. Nothing is sent to the hosted server.
  const client = new Client({ name: 'slopless-page-review', version: '1.0' })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['--import', 'tsx', 'src/mcp/stdio.ts'],
        env: process.env.SLOPLESS_DATA_DIR
          ? { SLOPLESS_DATA_DIR: process.env.SLOPLESS_DATA_DIR }
          : {},
      }),
    )
    const result = CallToolResultSchema.parse(
      await client.callTool({
        name: 'review_design',
        arguments: {
          revision: new Date().toISOString(),
          evidence: [],
          ...args,
          task,
          captures,
          ...(values.strict && { strictness: 'strict' }),
        },
      }),
    )
    if (result.isError || !result.structuredContent) {
      const first = result.content[0]
      throw Error(first?.type === 'text' ? first.text : 'Review failed.')
    }
    console.log(JSON.stringify(result.structuredContent, null, 2))
    if (result.structuredContent.status === 'issues') process.exitCode = 1
  } finally {
    await client.close()
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Could not review this preview.')
  process.exitCode = 2
})
