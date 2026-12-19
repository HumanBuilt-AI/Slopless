import { useCallback, useState } from 'react'
import type { Reference } from '@/lib/model'

// Separate keys avoid overwriting a milestone earned in another tab.
// Brief contents, project names and reference IDs never go into progress storage.
export function useSetup(scope: string) {
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const key = 'slopless-setup-v1-' + scope + '-'
  function read(name: string) {
    if (name in flags) return flags[name]
    if (typeof window === 'undefined') return false
    try {
      return localStorage.getItem(name) === '1'
    } catch {
      return false
    }
  }
  const set = useCallback((name: string, value: boolean) => {
    setFlags((prev) => (prev[name] === value ? prev : { ...prev, [name]: value }))
    try {
      if (value) localStorage.setItem(name, '1')
      else localStorage.removeItem(name)
    } catch {
      /* Keep the current session usable when storage is disabled. */
    }
  }, [])
  const previewed = read(key + 'preview')
  const onBrief = useCallback(
    (matches: Reference[]) => {
      if (!previewed && matches.some((r) => !r.example)) set(key + 'preview', true)
    },
    [key, previewed, set],
  )
  return {
    previewed,
    onBrief,
    dismissed: read(key + 'hidden'),
    dismiss: (hide: boolean) => set(key + 'hidden', hide),
  }
}
