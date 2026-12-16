import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const config = join(root, '.codex', 'config.toml')
const entry = [
  '[mcp_servers.slopless]',
  'command = ' + JSON.stringify(process.execPath),
  'args = ["--import", "tsx", "src/mcp/stdio.ts"]',
  'cwd = ' + JSON.stringify(root),
  '',
].join('\n')

// Never replace an existing configuration or register the library on other projects.
if (process.argv.includes('--print')) {
  process.stdout.write(entry)
} else {
  await mkdir(join(root, '.codex'), { recursive: true })
  try {
    await writeFile(config, entry, { flag: 'wx', mode: 0o600 })
    console.log(
      'Added the Slopless MCP server to this project. Open a new Codex chat here to use it.',
    )
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    if ((await readFile(config, 'utf8')) === entry)
      console.log('Slopless is already configured for this project.')
    else {
      console.error(
        'Kept your existing .codex/config.toml unchanged. To connect, merge this section into that file.\n\n' +
          entry,
      )
      process.exitCode = 1
    }
  }
}
