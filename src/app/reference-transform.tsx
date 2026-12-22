import NextImage from 'next/image'
import { useState, type CSSProperties } from 'react'
import {
  AlignLeft,
  ChartColumn,
  Contrast,
  Image,
  Italic,
  Maximize,
  Palette,
  Pause,
  Play,
  ScanLine,
  Smile,
  Sun,
  Type,
  Waves,
} from 'lucide-react'
import archive from '../../public/examples/archive.jpg'
import forma from '../../public/examples/forma.jpg'
import goodside from '../../public/examples/goodside.jpg'
import ledger from '../../public/examples/ledger.jpg'
import north from '../../public/examples/north.jpg'
import offset from '../../public/examples/offset.jpg'
import terrain from '../../public/examples/terrain.jpg'
import tidal from '../../public/examples/tidal.jpg'
import wilder from '../../public/examples/wilder.jpg'
import { BrandMark } from './shared'
import './reference-transform.css'

// Each trio fills the same three output rows. A repeated source illustrates a different choice.
const examples = [
  { image: forma, icon: Type, instruction: 'Lead with bold type', accent: '#e8e5dd' },
  { image: wilder, icon: Image, instruction: 'Use wide photos', accent: '#ffdc9d' },
  { image: offset, icon: Palette, instruction: 'Keep one vivid accent', accent: '#ffab87' },
  { image: north, icon: Contrast, instruction: 'Use black and white', accent: '#d5d5d5' },
  { image: ledger, icon: ChartColumn, instruction: 'Align chart bars', accent: '#dff398' },
  { image: terrain, icon: ScanLine, instruction: 'Frame the landscape', accent: '#efc5a4' },
  { image: wilder, icon: Sun, instruction: 'Draw out warm light', accent: '#ffd598' },
  { image: forma, icon: AlignLeft, instruction: 'Line up left edges', accent: '#dedbd2' },
  { image: offset, icon: Maximize, instruction: 'Enlarge the pattern', accent: '#ffab87' },
  { image: goodside, icon: Smile, instruction: 'Give the brand a face', accent: '#c6b3ed' },
  { image: archive, icon: Italic, instruction: 'Mix in italics', accent: '#e8b78e' },
  { image: tidal, icon: Waves, instruction: 'Echo the ocean blues', accent: '#9ccfe3' },
]

// Start mid-cycle so both sides are populated on the first frame.
function timing(index: number) {
  return {
    animationDelay: index * 3 - 34 + 's',
    '--accent-color': examples[index].accent,
  } as CSSProperties
}

function ReferenceCard({ index }: { index: number }) {
  const { image } = examples[index]
  const [source, setSource] = useState<'optimized' | 'original' | 'preview'>('optimized')
  // Change the source in place so a failed download never restarts the animation.
  return (
    <NextImage
      src={source === 'preview' && image.blurDataURL ? image.blurDataURL : image}
      width={image.width}
      height={image.height}
      alt=""
      loading="eager"
      sizes="(max-width: 900px) 28vw, 250px"
      unoptimized={source !== 'optimized'}
      onError={() => setSource(source === 'optimized' ? 'original' : 'preview')}
      style={{ ...timing(index), backgroundImage: `url("${image.blurDataURL}")` }}
    />
  )
}

export function ReferenceTransform() {
  const [paused, pause] = useState(false)
  return (
    <div className="transform-stage" data-paused={paused}>
      <div className="reference-stream" aria-hidden="true">
        {examples.map(({ instruction }, i) => (
          <ReferenceCard key={instruction} index={i} />
        ))}
      </div>
      <div className="transform-axis" aria-hidden="true">
        <div>
          {examples.map(({ instruction }, i) => (
            <span key={instruction} style={timing(i)} />
          ))}
          <BrandMark />
        </div>
      </div>
      <ul aria-label="Example design instructions">
        {[0, 1, 2].map((row) => (
          <li key={row}>
            {examples.map(
              ({ icon: Icon, instruction }, i) =>
                i % 3 === row && (
                  <span key={instruction} style={timing(i)}>
                    <Icon aria-hidden="true" />
                    {instruction}
                  </span>
                ),
            )}
          </li>
        ))}
      </ul>
      <button
        className="icon"
        type="button"
        aria-label={paused ? 'Play animation' : 'Pause animation'}
        onClick={() => pause(!paused)}
      >
        {paused ? <Play /> : <Pause />}
      </button>
    </div>
  )
}
