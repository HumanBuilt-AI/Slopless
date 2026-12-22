import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import './PillNav.css'

// React Bits Pill Nav by David Haz (see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/PillNav
// Glide, plain items and a pill indicator. Sample the two damped springs as
// CSS timing functions so interrupted transitions can start from the current pose.
const bounce = 0.51
const stretch = 0.56
function spring(stiffness: number) {
  const damping = 1 - 0.55 * bounce
  const omega = Math.sqrt(stiffness)
  const decay = damping * omega
  const frequency = omega * Math.sqrt(1 - damping ** 2)
  const values = Array.from({ length: 37 }, (_, index) => {
    if (index === 36) return 1
    const t = index / 60
    return (
      1 -
      Math.exp(-decay * t) *
        (Math.cos(frequency * t) + (decay / frequency) * Math.sin(frequency * t))
    ).toFixed(5)
  })
  return 'linear(' + values.join(',') + ')'
}

const timing = {
  '--lead': spring(520 * (1 + 0.9 * stretch)),
  '--trail': spring(520 * (1 - 0.5 * stretch)),
} as CSSProperties

type Props = { label: string; className: string; active: string | number; children: ReactNode }

export function PillNav({ label, className, active, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current!
    const selected = bar.querySelector<HTMLButtonElement>('button[aria-pressed=true]')!
    const buttons = bar.querySelectorAll('button')
    let target = selected
    const place = (button: HTMLButtonElement) => {
      target = button
      const left = button.offsetLeft
      const end = left + button.offsetWidth
      const old = parseFloat(bar.style.getPropertyValue('--left'))
      if (left !== old) bar.dataset.travel = left > old ? 'right' : 'left'
      bar.style.setProperty('--left', left + 'px')
      bar.style.setProperty('--end', end + 'px')
      buttons.forEach((item) => item.toggleAttribute('data-lit', item === button))
    }
    const reset = () => place(selected)
    const hover = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const button = (event.target as Element).closest('button')
      if (button && button !== target) place(button)
    }
    const focus = (event: FocusEvent) => {
      if (event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible'))
        place(event.target)
    }
    const measure = () => {
      place(target)
      const left = selected.offsetLeft
      if (left < bar.scrollLeft || left + selected.offsetWidth > bar.scrollLeft + bar.clientWidth)
        bar.scrollLeft = left - (bar.clientWidth - selected.offsetWidth) / 2
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    buttons.forEach((button) => observer.observe(button))
    bar.addEventListener('pointerover', hover)
    bar.addEventListener('pointerleave', reset)
    bar.addEventListener('focusin', focus)
    bar.addEventListener('focusout', reset)
    return () => {
      observer.disconnect()
      bar.removeEventListener('pointerover', hover)
      bar.removeEventListener('pointerleave', reset)
      bar.removeEventListener('focusin', focus)
      bar.removeEventListener('focusout', reset)
    }
  }, [active])
  return (
    <div
      ref={ref}
      className={'pill-nav ' + className}
      style={timing}
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  )
}
