import type { ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { AppIcon, type AppIconName } from './app-icon'
import { useSidebarCard } from './use-sidebar-card'
import './side-card.css'

// The sidebar's last row. Its card holds what people need once in a while.
export function AccountMenu({
  label,
  items,
  children,
}: {
  label: string
  items: { label: string; icon: AppIconName; select: () => void }[]
  children: ReactNode
}) {
  const { id, row, card, onBeforeToggle, leave } = useSidebarCard()
  return (
    <>
      <button type="button" className="account" aria-label={label} ref={row} popoverTarget={id}>
        {children}
        <ChevronsUpDown />
      </button>
      <div
        id={id}
        ref={card}
        popover="auto"
        role="group"
        aria-label={label}
        className="side-card account-card"
        onBeforeToggle={onBeforeToggle}
      >
        {items.map(({ label, icon, select }) => (
          <button key={label} type="button" onClick={() => leave(select)}>
            <AppIcon name={icon} />
            {label}
          </button>
        ))}
      </div>
    </>
  )
}
