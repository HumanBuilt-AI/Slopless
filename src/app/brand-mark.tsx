import React from 'react'
export function BrandMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
      <path d="M98 4H34A30 30 0 0 0 34 64H66A2 2 0 0 1 66 68H24.96L19.4933 74.6667H66A8.6667 8.6667 0 0 0 66 57.3333H34A23.3333 23.3333 0 0 1 34 10.6667H92.5333Z" />
      <path
        fillOpacity="0.84"
        d="M89.2533 14.6667H34A19.3333 19.3333 0 0 0 34 53.3333H66A12.6667 12.6667 0 0 1 66 78.6667H16.2133L10.7467 85.3333H66A19.3333 19.3333 0 0 0 66 46.6667H34A12.6667 12.6667 0 0 1 34 21.3333H83.7867Z"
      />
      <path
        fillOpacity="0.68"
        d="M80.5067 25.3333H34A8.6667 8.6667 0 0 0 34 42.6667H66A23.3333 23.3333 0 0 1 66 89.3333H7.4667L2 96H66A30 30 0 0 0 66 36H34A2 2 0 0 1 34 32H75.04Z"
      />
    </svg>
  )
}
/** The logo, name and beta tag, as every page header shows them. */
export function Lockup() {
  return (
    <>
      <BrandMark />
      <span className="wordmark">Slopless</span>
      <span className="beta-tag">Beta</span>
    </>
  )
}
