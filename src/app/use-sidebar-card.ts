import { useEffect, useId, useRef } from 'react'

// A card that opens above a sidebar row. It uses the browser's top layer, so the sidebar's edges
// and the phone's navigation dialog cannot cut it off.
export function useSidebarCard() {
  const id = useId()
  const row = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  function place() {
    if (!row.current || !card.current) return
    const { left, top, width } = row.current.getBoundingClientRect()
    card.current.style.setProperty('--row', width + 'px')
    card.current.style.left = left + 'px'
    // The same margin on both sides of a phone.
    card.current.style.maxWidth = innerWidth - 2 * left + 'px'
    card.current.style.bottom = innerHeight - top + 8 + 'px'
    card.current.style.maxHeight = top - 16 + 'px'
  }
  useEffect(() => {
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [])
  return {
    id,
    row,
    card,
    onBeforeToggle(e: React.ToggleEvent<HTMLDivElement>) {
      if (e.newState === 'open') place()
    },
    leave(next: () => void) {
      card.current?.hidePopover()
      next()
    },
  }
}
