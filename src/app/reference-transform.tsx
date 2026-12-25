import NextImage, { type StaticImageData } from 'next/image'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import { references, spots, startIntro } from './paintbrush-intro'
import './reference-transform.css'

function ReferenceCard({ image }: { image: StaticImageData }) {
  const [source, setSource] = useState<'optimized' | 'original' | 'preview'>('optimized')
  // Change the source in place so a failed download never moves the card.
  return (
    <NextImage
      src={source === 'preview' && image.blurDataURL ? image.blurDataURL : image}
      width={image.width}
      height={image.height}
      alt=""
      loading="eager"
      sizes="(max-width: 999px) 60vw, 30vw"
      unoptimized={source !== 'optimized'}
      onError={() => setSource(source === 'optimized' ? 'original' : 'preview')}
      style={{ backgroundImage: `url("${image.blurDataURL}")` }}
    />
  )
}

/** The paintbrush marks what works in a reference and paints a note about it. */
export function ReferenceTransform() {
  const [paused, pause] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const intro = useRef<ReturnType<typeof startIntro>>(null)
  useLayoutEffect(() => {
    const scene = startIntro(stage.current!)
    intro.current = scene
    return () => scene.stop()
  }, [])
  return (
    <div className="transform-stage" data-paused={paused} ref={stage}>
      <div className="reference-stream" aria-hidden="true">
        {references.map(({ image }) => (
          <ReferenceCard key={image.src} image={image} />
        ))}
      </div>
      <canvas aria-hidden="true" />
      <ul aria-label="Example design instructions">
        {references.map(({ backing, notes }) =>
          notes.map(({ icon, text }, row) => (
            <li
              key={text}
              style={
                {
                  left: spots[row][0] + 'cqw',
                  top: spots[row][1] + 'cqw',
                  '--backing': backing,
                } as CSSProperties
              }
            >
              <span>
                <img src={`/intro/${icon}.webp`} width={128} height={128} alt="" />
                {text}
              </span>
            </li>
          )),
        )}
      </ul>
      <div className="intro-shadow" aria-hidden="true" />
      <div className="intro-brush" aria-hidden="true" />
      <button
        className="icon"
        type="button"
        aria-label={paused ? 'Play animation' : 'Pause animation'}
        onClick={() => {
          pause(!paused)
          intro.current?.play(paused)
        }}
      >
        {paused ? <Play /> : <Pause />}
      </button>
    </div>
  )
}
