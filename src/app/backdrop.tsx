// Scott's own city photos crossfade slowly behind the glass, one every ten seconds.
// The first stays put for reduced motion. Order starts with the darkest, so the first
// view behind the sign-in card is the calmest.
const photos = [
  'night',
  'marina-city',
  'manhattan-bridge',
  'river-loews',
  'chicago-night',
  'harbor-mirror',
  'dumbo-night',
  'river-monroe',
]

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      {photos.map((name, i) => (
        <div
          key={name}
          style={{
            backgroundImage: `url(/backdrop/${name}.webp)`,
            animationDelay: `${i * 10 - 2}s`,
          }}
        />
      ))}
    </div>
  )
}
