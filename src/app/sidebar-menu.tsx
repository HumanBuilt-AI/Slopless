import { useEffect, useRef, type ReactNode } from 'react'

// The scrolling middle of the sidebar. The logo above and the account below stay in view, and
// an edge fades only while there is more of the menu past it.
export function SidebarMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = menu.current!
    // A few pixels are only the menu's own padding, not a hidden row.
    const slack = 8
    const update = () => {
      el.toggleAttribute('data-above', el.scrollTop > slack)
      el.toggleAttribute('data-below', el.scrollHeight - el.clientHeight - el.scrollTop > slack)
    }
    // Rows change the height of the content without resizing the menu itself.
    const observer = new ResizeObserver(update)
    const watch = () => {
      observer.disconnect()
      observer.observe(el)
      for (const row of el.children) observer.observe(row)
    }
    const rows = new MutationObserver(watch)
    rows.observe(el, { childList: true })
    el.addEventListener('scroll', update, { passive: true })
    watch()
    return () => {
      observer.disconnect()
      rows.disconnect()
      el.removeEventListener('scroll', update)
    }
  }, [])

  return (
    <div className="menu" ref={menu}>
      {children}
    </div>
  )
}
