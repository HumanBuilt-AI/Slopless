// Scott's own city photos crossfade slowly behind the glass, one every ten seconds.
// The first stays put for reduced motion. Order starts with the darkest, so the first
// view behind the sign-in card is the calmest.
const photos = [
  'mural',
  'river-monroe-day',
  'maverick',
  'neon',
  'belmont-harbor',
  'faiccos',
  'rail-night',
  'fountain',
  'chicago-facade',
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
