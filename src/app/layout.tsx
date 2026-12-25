import { websiteId } from '@/lib/umami'
import '@fontsource-variable/funnel-display/wght.css'
import '@fontsource-variable/gabarito/wght.css'
import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/big-shoulders/wght.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './globals.css'
import './directions.css'
import { Splash, splashDecision } from './splash'
import { Backdrop } from './backdrop'
import { showGradient } from './background'
import './splash.css'
export const metadata = {
  title: 'Slopless — Reference library',
  description:
    'Collect design references and turn them into project-specific briefs for your coding tools.',
  robots: { index: false, follow: false },
  appleWebApp: { title: 'Slopless', statusBarStyle: 'black' },
  // Next only writes mobile-web-app-capable, which older iPhones ignore.
  other: { 'apple-mobile-web-app-capable': 'yes' },
}
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: splashDecision }} />
        {process.env.VERCEL_ENV === 'production' && (
          <script
            defer
            src="https://cloud.umami.is/script.js"
            data-website-id={websiteId}
            data-exclude-hash="true"
            data-exclude-search="true"
          />
        )}
      </head>
      <body>
        <Splash />
        {showGradient && <Backdrop />}
        {children}
      </body>
    </html>
  )
}
