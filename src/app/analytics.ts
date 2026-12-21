import { useEffect } from 'react'

type Action =
  | 'signup'
  | 'search'
  | 'reference_saved'
  | 'reference_starred'
  | 'gut_check_started'
  | 'gut_check_completed'
  | 'gut_check_saved'

export function track(name: Action, source?: string) {
  function send() {
    const tracker = (
      window as Window & {
        umami?: { track: (event: string, data?: { source: string }) => Promise<unknown> }
      }
    ).umami
    try {
      void tracker?.track(name, source ? { source } : undefined)?.catch(() => {})
    } catch {
      // A blocked tracker should never affect the action.
    }
  }
  const script = document.querySelector('script[data-website-id]')
  if (!script) return
  if (!('umami' in window) && document.readyState !== 'complete')
    script.addEventListener('load', send, { once: true })
  else send()
}

export function useSearchTracking(query: string, source: string) {
  const term = query.trim()
  useEffect(() => {
    if (!term) return
    const timer = setTimeout(() => track('search', source), 800)
    return () => clearTimeout(timer)
  }, [term, source])
}
