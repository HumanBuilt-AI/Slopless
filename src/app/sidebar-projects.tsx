import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Plus } from 'lucide-react'

// Each account keeps its own choice. The sidebar and the phone menu share it.
export function useProjectsOpen(scope: string) {
  const [changed, setChanged] = useState<boolean>()
  const key = 'slopless-projects-closed-v1-' + scope
  function saved() {
    if (typeof window === 'undefined') return true
    try {
      return localStorage.getItem(key) !== '1'
    } catch {
      return true
    }
  }
  function set(open: boolean) {
    setChanged(open)
    try {
      if (open) localStorage.removeItem(key)
      else localStorage.setItem(key, '1')
    } catch {
      /* Keep the current session usable when storage is disabled. */
    }
  }
  return [changed ?? saved(), set] as const
}

export function SidebarProjects({
  open,
  toggle,
  create,
  children,
}: {
  open: boolean
  toggle: (open: boolean) => void
  create: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <>
      <div className="group-title">
        <button
          className="group-toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => toggle(!open)}
        >
          Projects
          <ChevronDown />
        </button>
        <button
          aria-label="Create project from sidebar"
          title="New project"
          className="icon"
          onClick={create}
        >
          <Plus />
        </button>
      </div>
      <div className="group-list" id={id} data-closed={!open || undefined}>
        <div>{children}</div>
      </div>
    </>
  )
}
