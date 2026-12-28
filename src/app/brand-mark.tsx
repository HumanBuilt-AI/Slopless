import { bands, beta } from '../lib/brand'
import React from 'react'
export const copyright = '© 2026 Scott Anthony Galetto. All rights reserved.'
export function BrandMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
      <path d={bands[0]} />
      <path fillOpacity="0.84" d={bands[1]} />
      <path fillOpacity="0.68" d={bands[2]} />
    </svg>
  )
}
/* The letters are Figtree Semibold outlines. Browsers snap live text to whole pixels, which left it off-center in the pill. */
function BetaTag() {
  return (
    <svg className="beta-tag" viewBox="0 0 42 19" role="img" aria-label="Beta">
      <rect x="0.5" y="0.5" width="41" height="18" rx="9" />
      <path d={beta} />
    </svg>
  )
}
/** The logo, name and beta tag, as every page header shows them. */
export function Lockup() {
  return (
    <>
      <BrandMark />
      <span className="wordmark">Slopless</span>
      <BetaTag />
    </>
  )
}
