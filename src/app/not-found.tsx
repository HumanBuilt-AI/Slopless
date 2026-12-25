import { BetaTag, BrandMark } from './brand-mark'
import './not-found.css'

export const metadata = { title: 'Page not found · Slopless' }

export default function NotFound() {
  return (
    <div className="sl-lost">
      <header>
        <a className="brand" href="/">
          <BrandMark />
          Slopless
          <BetaTag />
        </a>
      </header>
      <main>
        <div className="sl-lost-art" aria-hidden="true">
          <img src="/lemon/lost.webp" alt="" width={938} height={862} />
        </div>
        <div className="sl-lost-copy">
          <p className="sl-lost-kicker">Error 404</p>
          <h1>This page is a lemon.</h1>
          <p>Nothing lives at this address, and pulling the computer apart did not help.</p>
          <div className="sl-lost-actions">
            <a className="btn primary" href="/">
              Open Slopless
            </a>
            <a className="btn" href="/docs">
              Read the guide
            </a>
          </div>
        </div>
      </main>
    </div>
  )
}
