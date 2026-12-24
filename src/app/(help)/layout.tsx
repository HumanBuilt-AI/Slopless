import { BetaTag, BrandMark } from '../brand-mark'
import './help.css'

export const metadata = { robots: { index: true, follow: true } }

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sl-help">
      <header>
        <a className="brand" href="/">
          <BrandMark />
          Slopless
          <BetaTag />
        </a>
        <nav aria-label="Help">
          <a href="/docs">Guide</a>
          <a href="/privacy">Privacy</a>
          <a href="/support">Support</a>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <span>Slopless by HumanBuilt AI</span>
        <a href="/">Open Slopless →</a>
      </footer>
    </div>
  )
}
