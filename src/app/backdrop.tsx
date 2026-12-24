// Scott's own city photos crossfade slowly behind the glass, one every ten seconds.
// The first stays put for reduced motion. Order starts with the darkest, so the first
// view behind the sign-in card is the calmest.
// `at` is the latitude and longitude from the original photo. The WebP copies carry no
// location, so a photo without `at` shows no label. This page is public: round to three
// decimals (about 100 m) and leave out anything taken from a home.
type Photo = { name: string; at?: [latitude: number, longitude: number] }
const photos: Photo[] = [
  { name: 'night' },
  { name: 'marina-city' },
  { name: 'manhattan-bridge' },
  { name: 'river-loews' },
  { name: 'chicago-night' },
  { name: 'harbor-mirror' },
  { name: 'dumbo-night' },
  { name: 'river-monroe' },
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
