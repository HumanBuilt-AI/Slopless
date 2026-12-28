import { setTimeout as delay } from 'node:timers/promises'
import { cloudWorker } from '../src/lib/cloud'
import { localStore } from '../src/lib/local'
import { tick, type WorkerStore } from '../src/mcp/worker'
import { director } from '../src/mcp/autonomy'
import { providers } from '../src/mcp/generate'

async function main() {
  const owners = [
    ...new Set(
      process.env.SLOPLESS_AUTONOMOUS_USERS?.split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ]
  if (
    !owners.length ||
    owners.some((id) => {
      const claude = director(id, 'claude')
      const canUseClaude =
        claude &&
        (claude.startsWith('anthropic/')
          ? process.env.VERCEL_OIDC_TOKEN
          : process.env.ANTHROPIC_API_KEY)
      return !providers(id).length || (!canUseClaude && !director(id, 'gemini'))
    })
  )
    throw Error(
      'Configure the autonomous allowlist, director and image provider credentials first.',
    )
  const stores = owners.map((owner): WorkerStore => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY
    if (owner === 'local' && !url && !key) {
      const store = localStore()
      return {
        owner,
        loops: store.loops!,
        history: store.history!,
        async image(id) {
          const ref = (await store.list()).references.find((r) => r.id === id)
          if (!ref) throw Error('Missing reference.')
          return store.image(ref)
        },
      }
    }
    if (!url || !key || owner === 'local')
      throw Error('Use separate hosted and local worker settings.')
    return cloudWorker(url, key, owner)
  })
  let stopping = false
  for (const signal of ['SIGTERM', 'SIGINT'] as const)
    process.once(signal, () => {
      stopping = true
    })
  do {
    await Promise.all(
      stores.map(async (store) => {
        try {
          const state = await tick(store)
          if (!['idle', 'busy'].includes(state)) console.log('Creative Loop:', state)
        } catch {
          console.warn('Creative Loop store unavailable. Check worker configuration.')
        }
      }),
    )
    if (process.argv.includes('--once') || stopping) return
    await delay(10000)
  } while (!stopping)
}
main().catch(() => {
  console.error('Creative worker startup failed. Check the server configuration in README.')
  process.exitCode = 1
})
