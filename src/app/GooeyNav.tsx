import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { gooey } from './gooey'
import './GooeyNav.css'

const still =
  '(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)'

type Props = { label: string; className: string; active: string; children: ReactNode }

/** A row of buttons whose selected pill breaks into drops and pours into the next choice. */
export function GooeyNav({ label, className, active, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const goo = useRef<ReturnType<typeof gooey>>(null)
  const current = useRef(-1)

  useLayoutEffect(() => {
    const bar = ref.current!
    const effect = (goo.current = gooey(bar, canvas.current!))
    const prepare = () => {
      if (!matchMedia(still).matches) effect.prepare()
    }
    bar.addEventListener('pointerover', prepare, { once: true })
    return () => {
      bar.removeEventListener('pointerover', prepare)
      effect.destroy()
    }
  }, [])

  useLayoutEffect(() => {
    const bar = ref.current!
    const buttons = Array.from(bar.querySelectorAll('button'))
    const index = buttons.findIndex((button) => button.matches('[aria-pressed=true]'))
    const place = () => {
      const { offsetLeft, offsetWidth } = buttons[index]
      bar.style.setProperty('--left', offsetLeft + 'px')
      bar.style.setProperty('--end', offsetLeft + offsetWidth + 'px')
    }
    const from = current.current
    current.current = index
    if (from !== -1 && from !== index && !matchMedia(still).matches) goo.current!.pour(from, index)
    place()
    let width = bar.clientWidth
    const observer = new ResizeObserver(() => {
      if (bar.clientWidth !== width) goo.current!.stop()
      width = bar.clientWidth
      place()
    })
    observer.observe(bar)
    buttons.forEach((button) => observer.observe(button))
    return () => observer.disconnect()
  }, [active])

  return (
    <div ref={ref} className={'gooey-nav ' + className} role="group" aria-label={label}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  )
}
