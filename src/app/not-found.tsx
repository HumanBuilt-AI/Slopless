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
          <span className="sl-lost-code">404</span>
          <img src="/owl/owl.webp" alt="" width={400} height={440} />
        </div>
        <div className="sl-lost-copy">
          <p className="sl-lost-kicker">Error 404</p>
          <h1>Hoo moved this page?</h1>
          <p>
            Nothing lives at this address. The owl checked twice, then checked the references. Still
            nothing.
          </p>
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
