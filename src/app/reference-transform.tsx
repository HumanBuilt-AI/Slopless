import { useState } from 'react'
import { Image, Pause, Play, Type, Palette } from 'lucide-react'
import { BrandMark } from './shared'
import './reference-transform.css'

const examples = [
  { image: 'forma', icon: Type, instruction: 'Lead with bold type' },
  { image: 'wilder', icon: Image, instruction: 'Use wide photos' },
  { image: 'offset', icon: Palette, instruction: 'Keep one vivid accent' },
]

export function ReferenceTransform() {
  const [paused, pause] = useState(false)
  return (
    <div className="transform-stage" data-paused={paused}>
      <div className="reference-stream" aria-hidden="true">
        {examples.map(({ image }) => (
          <img key={image} src={'/examples/' + image + '.jpg'} alt="" />
        ))}
      </div>
      <div className="transform-axis" aria-hidden="true">
        <div>
          <BrandMark />
        </div>
      </div>
      <ul aria-label="Example brief from three references">
        {examples.map(({ icon: Icon, instruction }) => (
          <li key={instruction}>
            <Icon aria-hidden="true" />
            {instruction}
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
