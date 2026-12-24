import { useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import './sidebar-projects.css'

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

// The tree is modelled on React Bits Branched Menu by David Haz (see public/react-bits-license.txt).
// https://www.reactbits.dev/micro/branched-menu
// It has one section, so the outer rail and its marker are left out.
const PAD = 6
const TRUNK = 20
const RADIUS = 10
const END = 38
const FOLD = 190
const DRAW = 430
const BEND = (Math.PI * RADIUS) / 2

const phone = '(max-width: 850px)'
function watchPhone(change: () => void) {
  const query = matchMedia(phone)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

export type Branch = {
  id: string
  label: string
  icon: ReactNode
  count?: number
  current?: boolean
  select: () => void
}

export function SidebarProjects({
  open,
  toggle,
  create,
  branches,
}: {
  open: boolean
  toggle: (open: boolean) => void
  create: () => void
  branches: Branch[]
}) {
  const id = useId()
  // Phone rows keep a full-size touch target.
  const row = useSyncExternalStore(
    watchPhone,
    () => (matchMedia(phone).matches ? 44 : 35),
    () => 35,
  )
  const height = PAD * 2 + branches.length * row
  const bendAt = (i: number) => PAD + (i + 0.5) * row - RADIUS
  const bend = `a ${RADIUS} ${RADIUS} 0 0 0 ${RADIUS} ${RADIUS} H ${END}`
  const length = (i: number) => bendAt(i) + BEND + END - TRUNK - RADIUS
  // One path, so the translucent strokes don't darken where they meet.
  const tree =
    `M ${TRUNK} 0 V ${bendAt(branches.length - 1)} ` +
    branches.map((_, i) => `M ${TRUNK} ${bendAt(i)} ${bend}`).join(' ')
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
      <div
        className="branches"
        id={id}
        data-closed={!open || undefined}
        style={
          { '--row': row + 'px', '--fold': FOLD + 'ms', '--draw': DRAW + 'ms' } as CSSProperties
        }
      >
        <div>
          <div className="branch-tree" style={{ height }}>
            <svg width={END} height={height} aria-hidden="true">
              <path d={tree} />
              {branches.map((branch, i) => (
                <path
                  key={branch.id}
                  className="branch-reach"
                  d={`M ${TRUNK} 0 V ${bendAt(i)} ${bend}`}
                  strokeDasharray={length(i)}
                  style={{ strokeDashoffset: branch.current ? 0 : length(i) }}
                />
              ))}
            </svg>
            {branches.map((branch) => (
              <button
                key={branch.id}
                className="branch"
                aria-current={branch.current ? 'page' : undefined}
                title={branch.label}
                onClick={branch.select}
              >
                {branch.icon}
                <b>{branch.label}</b>
                {branch.count !== undefined && <span>{branch.count}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
