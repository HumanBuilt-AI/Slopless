import { useEffect, useId, useState, type InputHTMLAttributes } from 'react'
import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import './KeyReveal.css'

// React Bits Key Reveal by David Haz, toggle mode without the leading key icon.
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Micro/KeyReveal
// See public/react-bits-license.txt. Keep editable secrets in native inputs only.
function useReveal(disabled = false) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const hide = () => setOpen(false)
    if (disabled) return hide()
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        hide()
      }
    }
    const timer = window.setTimeout(hide, 5000)
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', hide)
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', hide)
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [open, disabled])
  return { visible: open && !disabled, toggle: () => setOpen(!open), disabled }
}

function RevealButton({
  label,
  visible,
  toggle,
  disabled,
}: ReturnType<typeof useReveal> & { label: string }) {
  const title = (visible ? 'Hide ' : 'Reveal ') + label
  return (
    <button
      type="button"
      className="reveal-eye"
      aria-label={title}
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={toggle}
    >
      {visible ? (
        <>
          <svg className="reveal-timer" viewBox="0 0 36 36" aria-hidden="true">
            <rect x="1" y="1" width="34" height="34" rx="10" pathLength="1" />
          </svg>
          <EyeOff aria-hidden="true" />
        </>
      ) : (
        <Eye aria-hidden="true" />
      )}
    </button>
  )
}

export function SecretField({
  label,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  const reveal = useReveal(input.readOnly)
  return (
    <div className="secret-field">
      <label htmlFor={id}>{label}</label>
      <div className="secret-entry">
        <input
          {...input}
          id={id}
          type={reveal.visible ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
        <RevealButton {...reveal} label={label.toLowerCase()} />
      </div>
    </div>
  )
}

export function KeyReveal({
  value,
  label,
  disabled,
}: {
  value: string
  label: string
  disabled?: boolean
}) {
  const reveal = useReveal(disabled)
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 1800)
    return () => clearTimeout(timer)
  }, [feedback])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback('Copied')
    } catch {
      setFeedback('Copy failed')
    }
  }
  return (
    <div className="key-reveal">
      <span className="sr-only">{reveal.visible ? value : label + ' hidden'}</span>
      <span className="key-chars" aria-hidden="true">
        {Array.from(value, (character, index) => {
          const secret = index >= 3 && index < value.length - 4
          return (
            <span key={index}>
              {secret ? (
                <span
                  className="key-digit"
                  key={String(reveal.visible)}
                  style={{ animationDelay: Math.min(300, (index - 3) * 16) + 'ms' }}
                >
                  {reveal.visible ? character : '•'}
                </span>
              ) : (
                character
              )}
            </span>
          )
        })}
      </span>
      <RevealButton {...reveal} label={label} />
      <button
        type="button"
        onClick={copy}
        disabled={disabled}
        title={'Copy ' + label}
        aria-label={'Copy ' + label}
      >
        {feedback === 'Copied' ? <Check /> : <Copy />}
      </button>
      <span role="status">{feedback}</span>
    </div>
  )
}
