// Scott's own city photos crossfade slowly behind the glass, one every ten seconds.
// The first stays put for reduced motion. Order starts with the darkest, so the first
// view behind the sign-in card is the calmest.
// `at` is the latitude and longitude from the original photo. The WebP copies carry no
// location, so a photo without `at` shows no label. This page is public: round to three
// decimals (about 100 m).
type Photo = { name: string; at?: [latitude: number, longitude: number] }
const photos: Photo[] = [
  { name: 'mural', at: [40.743, -73.999] },
  { name: 'river-monroe-day', at: [41.879, -87.638] },
  { name: 'maverick', at: [40.838, -73.939] },
  { name: 'neon', at: [40.719, -74.005] },
  { name: 'belmont-harbor', at: [41.943, -87.637] },
  { name: 'faiccos', at: [40.731, -74.003] },
  { name: 'rail-night', at: [41.874, -87.624] },
  { name: 'fountain', at: [40.731, -73.997] },
  { name: 'chicago-facade', at: [41.879, -87.634] },
]

const degrees = (value: number, [positive, negative]: string) =>
  `${Math.abs(value).toFixed(3)}° ${value < 0 ? negative : positive}`

// The coordinates ride a turning ring, after React Bits' Circular Text (see
// public/react-bits-license.txt). Latitude takes one half and longitude the other.
export function Backdrop() {
  const delay = (i: number) => ({ animationDelay: `${i * 10 - 2}s` })
  return (
    <>
      <div className="backdrop" aria-hidden="true">
        {photos.map(({ name }, i) => (
          <div key={name} style={{ backgroundImage: `url(/backdrop/${name}.webp)`, ...delay(i) }} />
        ))}
      </div>
      <div className="places" aria-hidden="true">
        <svg viewBox="-44 -44 88 88" fill="none" stroke="currentColor">
          <circle r="28" />
          <g strokeWidth="1.3">
            <circle r="9" />
            <ellipse rx="4" ry="9" />
            <path d="M-8.5-3h17M-8.5 3h17" />
          </g>
        </svg>
        <svg className="places-turn" viewBox="-44 -44 88 88">
          <path id="place-ring" d="M-32 0a32 32 0 0 1 64 0a32 32 0 0 1-64 0" fill="none" />
          <circle cx="-36" r="1.5" />
          <circle cx="36" r="1.5" />
          {photos.map(
            ({ name, at }, i) =>
              at && (
                <text key={name} data-first={i === 0 || undefined} style={delay(i)}>
                  <textPath href="#place-ring" startOffset="25%">
                    {degrees(at[0], 'NS')}
                  </textPath>
                  <textPath href="#place-ring" startOffset="75%">
                    {degrees(at[1], 'EW')}
                  </textPath>
                </text>
              ),
          )}
        </svg>
      </div>
    </>
  )
}
