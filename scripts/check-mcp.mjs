import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const client = new Client({ name: 'slopless-check', version: '1.0.0' })
async function call(name, args = {}) {
  const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
  const [brief, ...images] = result.content
  assert(brief?.type === 'text', 'Expected a text result.')
  if (result.isError) throw new Error(brief.text)
  return { text: brief.text, images, data: result.structuredContent }
}
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/mcp/stdio.ts'],
      cwd,
      env: process.env.SLOPLESS_DATA_DIR
        ? { SLOPLESS_DATA_DIR: process.env.SLOPLESS_DATA_DIR }
        : {},
    }),
  )
  const tools = (await client.listTools()).tools.map((t) => t.name)
  for (const name of ['list_library', 'get_design_brief', 'add_reference'])
    assert(tools.includes(name))
  console.log('Connected to Slopless · ' + tools.join(', '))
  const library = JSON.parse((await call('list_library')).text)
  const task =
    process.argv.slice(2).join(' ').trim() ||
    'Design a homepage for a design festival with a program and a ticket link.'
  const args = { task }
  if (process.env.SLOPLESS_PROJECT) args.project = process.env.SLOPLESS_PROJECT
  if (process.env.SLOPLESS_DIRECTION) args.direction = process.env.SLOPLESS_DIRECTION
  const result = await call('get_design_brief', args)
  assert(result.text.includes('Design checks'))
  const clean = await call('get_design_brief', {
    ...args,
    include_analysis: false,
    include_images: false,
  })
  assert.equal(clean.images.length, 0)
  assert.equal(result.data.image_count, result.images.length)
  assert.deepEqual(clean.data.references, result.data.references)
  assert.equal(clean.data.image_count, 0)
  for (const image of result.images) {
    assert(image.type === 'image' && image.mimeType === 'image/jpeg')
    await sharp(Buffer.from(image.data, 'base64')).resize(1, 1).raw().toBuffer()
  }
  console.log('Default direction · ' + library.default_direction)
  console.log(result.text)
  console.log(
    '\nReceived ' + result.images.length + ' valid image(s). The text-only call also succeeded.',
  )
  if (!result.images.length)
    console.log(
      'Select references for the direction or choose a project with saved images to test image delivery.',
    )
} finally {
  await client.close()
}
