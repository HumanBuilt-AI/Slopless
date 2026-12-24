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

export function Backdrop() {
  const delay = (i: number) => ({ animationDelay: `${i * 10 - 2}s` })
  return (
    <div className="backdrop" aria-hidden="true">
      {photos.map(({ name }, i) => (
        <div key={name} style={{ backgroundImage: `url(/backdrop/${name}.webp)`, ...delay(i) }} />
      ))}
      {photos.map(
        ({ name, at }, i) =>
          at && (
            <span key={name} data-first={i === 0 || undefined} style={delay(i)}>
              {degrees(at[0], 'NS')}, {degrees(at[1], 'EW')}
            </span>
          ),
      )}
    </div>
  )
}
