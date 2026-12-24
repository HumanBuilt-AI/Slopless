import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'

const key = 'slopless-sidebar-width-v1'
const smallest = 220
const step = 16
// The .shell rule in globals.css applies the same limits, so a saved width also fits a smaller window.
const largest = () => Math.round(Math.min(420, window.innerWidth * 0.33))
const limit = (width: number) => Math.round(Math.max(smallest, Math.min(largest(), width)))

// The width belongs to this browser's screen, not to an account. Undefined means the default.
export function useSidebarWidth() {
  const [changed, setChanged] = useState<{ width?: number }>()
  function saved() {
    if (typeof window === 'undefined') return
    try {
      return Number(localStorage.getItem(key)) || undefined
    } catch {
      return
    }
  }
  function set(width?: number) {
    setChanged({ width })
    try {
      if (width) localStorage.setItem(key, String(width))
      else localStorage.removeItem(key)
    } catch {
      /* Keep the current session usable when storage is disabled. */
    }
  }
  return [changed ? changed.width : saved(), set] as const
}

export function SidebarResize({
  sidebar,
  resize,
}: {
  sidebar: RefObject<HTMLElement | null>
  resize: (width?: number) => void
}) {
  const [size, measure] = useState({ width: smallest, max: smallest })
  const drag = useRef<{ grab: number; start: number; width?: number }>(undefined)
  const current = () => sidebar.current!.getBoundingClientRect().width

  useEffect(() => {
    const update = () => {
      const width = Math.round(current())
      if (width) measure({ width, max: largest() })
    }
    const observer = new ResizeObserver(update)
    observer.observe(sidebar.current!)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [sidebar])

  function onKeyDown(e: KeyboardEvent) {
    const next = {
      ArrowLeft: () => current() - step,
      ArrowRight: () => current() + step,
      Home: () => smallest,
      End: largest,
    }[e.key]
    if (next) resize(limit(next()))
    else if (e.key === 'Enter') resize()
    else return
    e.preventDefault()
  }

  return (
    <div
      className="sidebar-resize"
      role="separator"
      tabIndex={0}
      aria-label="Resize sidebar"
      aria-orientation="vertical"
      aria-controls="library-sidebar"
      aria-valuemin={smallest}
      aria-valuemax={size.max}
      aria-valuenow={size.width}
      aria-valuetext={size.width + ' pixels wide'}
      title="Drag to resize. Double-click to reset."
      onKeyDown={onKeyDown}
      onDoubleClick={() => resize()}
      onPointerDown={(e) => {
        if (e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { grab: e.clientX - current(), start: e.clientX }
      }}
      onPointerMove={(e) => {
        const now = drag.current
        // A double-click can wobble, so wait for a real drag.
        if (!now || (!now.width && Math.abs(e.clientX - now.start) < 3)) return
        now.width = limit(e.clientX - now.grab)
        // Skip React while dragging, so a large library doesn't render on every move.
        e.currentTarget.parentElement!.style.setProperty('--rail-width', now.width + 'px')
      }}
      onLostPointerCapture={() => {
        if (drag.current?.width) resize(drag.current.width)
        drag.current = undefined
      }}
    />
  )
}
