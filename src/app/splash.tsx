// The drawn-on S plays once per browser session on the home page, like Driftline's launch.
// A head script decides before first paint, so other pages and repeat visits never flash it.
export const splashDecision = `try{var d=document.documentElement,m=matchMedia('(prefers-reduced-motion: reduce)').matches;if(location.pathname==='/'&&!m&&!navigator.webdriver&&!sessionStorage.getItem('slopless-splash')){d.dataset.splash='1';sessionStorage.setItem('slopless-splash','1')}}catch(e){}`

const dismiss = `{const d=document.documentElement,s=document.getElementById('sl-splash');function done(){delete d.dataset.splash;document.removeEventListener('keydown',done)}if(d.dataset.splash&&s){s.addEventListener('animationend',function(e){if(e.target===s)done()});s.addEventListener('click',done);document.addEventListener('keydown',done)}}`

export function Splash() {
  return (
    <>
      <div id="sl-splash" aria-hidden="true">
        <svg viewBox="-4 0 108 100" fill="white">
          <defs>
            {/* Each mask follows the center of one band, from its top cut to its bottom cut. */}
            <mask
              id="sl-band-1"
              maskUnits="userSpaceOnUse"
              x="-10"
              y="-10"
              width="130"
              height="120"
            >
              <path
                pathLength="1"
                d="M104 7.333H34A26.667 26.667 0 0 0 34 60.667H66A5.333 5.333 0 0 1 66 71.333H14"
              />
            </mask>
            <mask
              id="sl-band-2"
              maskUnits="userSpaceOnUse"
              x="-10"
              y="-10"
              width="130"
              height="120"
            >
              <path pathLength="1" d="M96 18H34A16 16 0 0 0 34 50H66A16 16 0 0 1 66 82H5" />
            </mask>
            <mask
              id="sl-band-3"
              maskUnits="userSpaceOnUse"
              x="-10"
              y="-10"
              width="130"
              height="120"
            >
              <path
                pathLength="1"
                d="M88 28.667H34A5.333 5.333 0 0 0 34 39.333H66A26.667 26.667 0 0 1 66 92.667H-6"
              />
            </mask>
          </defs>
          <path
            mask="url(#sl-band-1)"
            d="M98 4H34A30 30 0 0 0 34 64H66A2 2 0 0 1 66 68H24.96L19.4933 74.6667H66A8.6667 8.6667 0 0 0 66 57.3333H34A23.3333 23.3333 0 0 1 34 10.6667H92.5333Z"
          />
          <path
            mask="url(#sl-band-2)"
            fillOpacity="0.84"
            d="M89.2533 14.6667H34A19.3333 19.3333 0 0 0 34 53.3333H66A12.6667 12.6667 0 0 1 66 78.6667H16.2133L10.7467 85.3333H66A19.3333 19.3333 0 0 0 66 46.6667H34A12.6667 12.6667 0 0 1 34 21.3333H83.7867Z"
          />
          <path
            mask="url(#sl-band-3)"
            fillOpacity="0.68"
            d="M80.5067 25.3333H34A8.6667 8.6667 0 0 0 34 42.6667H66A23.3333 23.3333 0 0 1 66 89.3333H7.4667L2 96H66A30 30 0 0 0 66 36H34A2 2 0 0 1 34 32H75.04Z"
          />
        </svg>
      </div>
      <script dangerouslySetInnerHTML={{ __html: dismiss }} />
    </>
  )
}
