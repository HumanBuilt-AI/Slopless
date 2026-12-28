import { mark } from '../lib/brand'

// The drawn-on S plays once per browser session on the home page, like Driftline's launch.
// A head script decides before first paint, so other pages and repeat visits never flash it.
export const splashDecision = `try{var d=document.documentElement,m=matchMedia('(prefers-reduced-motion: reduce)').matches;if(location.pathname==='/'&&!m&&!navigator.webdriver&&!sessionStorage.getItem('slopless-splash')){d.dataset.splash='1';sessionStorage.setItem('slopless-splash','1')}}catch(e){}`

const dismiss = `{const d=document.documentElement,s=document.getElementById('sl-splash');function done(){delete d.dataset.splash;document.removeEventListener('keydown',done)}if(d.dataset.splash&&s){s.addEventListener('animationend',function(e){if(e.target===s)done()});s.addEventListener('click',done);document.addEventListener('keydown',done)}}`

// Each line runs along the middle of one piece of the S, from where the pen starts to where it lifts.
const strokes = [
  'M100 14.6H50C35 14.6 26.6 21 26.6 31C26.6 38 29 43 36 50',
  'M24 8C14 16 9.6 24 9.6 35C9.6 52 30 60 62 61',
  'M38 39C70 40 90.4 48 90.4 65C90.4 76 86 84 76 92',
  'M64 50C71 57 73.4 62 73.4 69C73.4 79 65 85.4 50 85.4H0',
]

export function Splash() {
  return (
    <>
      <div id="sl-splash" aria-hidden="true">
        <svg viewBox="0 0 100 100" fill="white">
          <defs>
            {strokes.map((d, i) => (
              <mask
                key={d}
                id={'sl-part-' + (i + 1)}
                maskUnits="userSpaceOnUse"
                x="-10"
                y="-10"
                width="120"
                height="120"
              >
                <path pathLength="1" d={d} />
              </mask>
            ))}
          </defs>
          {mark.map((d, i) => (
            <path key={d} mask={`url(#sl-part-${i + 1})`} d={d} />
          ))}
        </svg>
      </div>
      <script dangerouslySetInnerHTML={{ __html: dismiss }} />
    </>
  )
}
