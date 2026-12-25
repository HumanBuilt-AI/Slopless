import React from 'react'
export const copyright = '© 2026 Scott Anthony Galetto. All rights reserved.'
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
/* The letters are Figtree Semibold outlines. Browsers snap live text to whole pixels, which left it off-center in the pill. */
function BetaTag() {
  return (
    <svg className="beta-tag" viewBox="0 0 42 19" role="img" aria-label="Beta">
      <rect x="0.5" y="0.5" width="41" height="18" rx="9" />
      <path d="M7.59 13V6H9.9Q10.62 6 11.14 6.22Q11.67 6.44 11.96 6.88Q12.25 7.31 12.25 7.96Q12.25 8.41 12.04 8.77Q11.82 9.13 11.44 9.37Q11.94 9.62 12.21 10.04Q12.49 10.46 12.49 11.04Q12.49 11.66 12.21 12.1Q11.92 12.54 11.41 12.77Q10.9 13 10.2 13ZM8.73 11.96H10.11Q10.67 11.96 10.98 11.69Q11.3 11.42 11.3 10.96Q11.3 10.46 10.95 10.18Q10.59 9.9 9.96 9.9H8.73ZM8.73 8.94H10Q10.5 8.94 10.79 8.67Q11.08 8.41 11.08 7.94Q11.08 7.46 10.75 7.21Q10.42 6.95 9.84 6.95H8.73ZM14.71 13V6H19.02V7.06H15.87V8.92H18.66V9.96H15.87V11.94H19.05V13ZM23.06 13V7.06H20.91V6H26.37V7.06H24.22V13ZM27.59 13 30.38 6H31.62L34.41 13H33.18L32.5 11.28H29.5L28.82 13ZM29.89 10.25H32.11L31 7.45Z" />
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
