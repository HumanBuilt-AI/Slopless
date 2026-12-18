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
import { BrandMark } from './shared'
import './reference-transform.css'

// Each trio fills the same three output rows. A repeated source illustrates a different choice.
const examples = [
  { image: 'forma', icon: Type, instruction: 'Lead with bold type', accent: '#e8e5dd' },
  { image: 'wilder', icon: Image, instruction: 'Use wide photos', accent: '#ffdc9d' },
  { image: 'offset', icon: Palette, instruction: 'Keep one vivid accent', accent: '#ffab87' },
  { image: 'north', icon: Contrast, instruction: 'Use black and white', accent: '#d5d5d5' },
  { image: 'ledger', icon: ChartColumn, instruction: 'Align chart bars', accent: '#dff398' },
  { image: 'terrain', icon: ScanLine, instruction: 'Frame the landscape', accent: '#efc5a4' },
  { image: 'wilder', icon: Sun, instruction: 'Draw out warm light', accent: '#ffd598' },
  { image: 'forma', icon: AlignLeft, instruction: 'Line up left edges', accent: '#dedbd2' },
  { image: 'offset', icon: Maximize, instruction: 'Enlarge the pattern', accent: '#ffab87' },
  { image: 'goodside', icon: Smile, instruction: 'Give the brand a face', accent: '#c6b3ed' },
  { image: 'archive', icon: Italic, instruction: 'Mix in italics', accent: '#e8b78e' },
  { image: 'tidal', icon: Waves, instruction: 'Echo the ocean blues', accent: '#9ccfe3' },
]

// Start mid-cycle so both sides are populated on the first frame.
function timing(index: number) {
  return {
    animationDelay: index * 3 - 34 + 's',
    '--accent-color': examples[index].accent,
  } as CSSProperties
}

export function ReferenceTransform() {
  const [paused, pause] = useState(false)
  return (
    <div className="transform-stage" data-paused={paused}>
      <div className="reference-stream" aria-hidden="true">
        {examples.map(({ image, instruction }, i) => (
          <img key={instruction} style={timing(i)} src={'/examples/' + image + '.jpg'} alt="" />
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
