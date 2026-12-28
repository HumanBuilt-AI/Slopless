import type { ReactNode } from 'react'
import type { PaperIconName } from './paper-icon'

// Cream outlines with one coloured part each, on a 24px grid. They show the same things as the
// cut-paper icons. Several outlines are adapted from Lucide (ISC licence).
const drawings: Record<PaperIconName, { line: ReactNode; detail: ReactNode; color: string }> = {
  library: {
    color: '#7fb0cc',
    line: (
      <>
        <path d="M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2" />
        <rect x="8" y="2" width="14" height="14" rx="2" />
      </>
    ),
    detail: (
      <>
        <path d="m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16" />
        <circle cx="13" cy="7" r="1" />
      </>
    ),
  },
  star: {
    color: '#e8b045',
    line: (
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" />
    ),
    detail: (
      <path
        d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"
        transform="translate(12 12.4) scale(.3) translate(-12 -12)"
        fill="currentColor"
      />
    ),
  },
  compass: {
    color: '#ff8a42',
    line: <circle cx="12" cy="12" r="10" />,
    detail: (
      <path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" />
    ),
  },
  lemon: {
    color: '#efc04a',
    line: (
      <path
        d="M1.7 13c1.3-.3 2.2-.9 3-2.1C6.4 8.5 9 7.2 12 7.2s5.6 1.3 7.3 3.7c.8 1.2 1.7 1.8 3 2.1-1.3.3-2.2.9-3 2.1-1.7 2.4-4.3 3.7-7.3 3.7s-5.6-1.3-7.3-3.7c-.8-1.2-1.7-1.8-3-2.1z"
        transform="rotate(-32 12 13) translate(-.3 1.2)"
      />
    ),
    detail: <path d="M13.6 5.6c.2-2.4 2.3-3.9 5-3.6-.1 2.6-2.3 4.2-5 3.6z" />,
  },
  clapper: {
    color: '#ec6248',
    line: (
      <>
        <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z" />
        <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="m6.18 5.276 3.1 3.899m3.016-5.711 3.02 3.956" />
      </>
    ),
    detail: <path d="M10.5 13.9v4.2l3.6-2.1z" />,
  },
  signpost: {
    color: '#7fb0cc',
    line: (
      <>
        <path d="M12 2v1.5M12 9v2.5M12 17v5" />
        <path d="M5.5 3.5h10.7L20 6.25 16.2 9H5.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
      </>
    ),
    detail: <path d="M18.5 11.5H7.8L4 14.25 7.8 17h10.7a1 1 0 0 0 1-1v-3.5a1 1 0 0 0-1-1z" />,
  },
  rules: {
    color: '#c987b8',
    line: (
      <>
        <path d="M13 7 8.7 2.7a2.41 2.41 0 0 0-3.4 0L2.7 5.3a2.41 2.41 0 0 0 0 3.4L7 13" />
        <path d="m8 6 2-2m8 12 2-2" />
        <path d="m17 11 4.3 4.3c.94.94.94 2.46 0 3.4l-2.6 2.6c-.94.94-2.46.94-3.4 0L11 17" />
      </>
    ),
    detail: (
      <>
        <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
        <path d="m15 5 4 4" />
      </>
    ),
  },
  history: {
    color: '#a5ae55',
    line: (
      <>
        <path d="M2 12a10 10 0 1 0 10-10 10.83 10.83 0 0 0-7.49 3.04L2 7.5" />
        <path d="M2 2v5.5h5.5" />
      </>
    ),
    detail: <path d="M12 6.5V12l4 2.2" />,
  },
  folder: {
    color: '#e8b045',
    line: (
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    ),
    detail: <path d="M12 10v6m-3-3h6" />,
  },
  rocket: {
    color: '#ff8a42',
    line: (
      <>
        <path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z" />
        <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05" />
      </>
    ),
    detail: (
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    ),
  },
  play: {
    color: '#a5ae55',
    line: <circle cx="12" cy="12" r="10" />,
    detail: (
      <path d="M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z" />
    ),
  },
  plug: {
    color: '#e8b045',
    line: (
      <>
        <path d="M12 22v-5" />
        <path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z" />
      </>
    ),
    detail: <path d="M15 8V2M9 8V2" />,
  },
  add: {
    color: '#a5ae55',
    line: (
      <>
        <path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5" />
        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        <circle cx="9" cy="9" r="2" />
      </>
    ),
    detail: <path d="M16 5h6m-3-3v6" />,
  },
  brief: {
    color: '#ff8a42',
    line: (
      <>
        <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
        <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      </>
    ),
    detail: <path d="M10 9H8m8 4H8m8 4H8" />,
  },
  gear: {
    color: '#7fb0cc',
    line: (
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
    ),
    detail: <circle cx="12" cy="12" r="3" />,
  },
}

export function LineIcon({ name }: { name: PaperIconName }) {
  const { line, detail, color } = drawings[name]
  return (
    <svg
      className="line-icon"
      viewBox="0 0 24 24"
      width={22}
      height={22}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {line}
      <g color={color} stroke="currentColor">
        {detail}
      </g>
    </svg>
  )
}
