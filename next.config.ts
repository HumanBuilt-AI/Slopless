import type { NextConfig } from 'next'
const config: NextConfig = {
  turbopack: { root: process.cwd() },
  devIndicators: false,
  poweredByHeader: false,
  // PDFium finds its WebAssembly file beside its own code, so it can't be bundled.
  serverExternalPackages: ['sharp', '@hyzyla/pdfium'],
  outputFileTracingIncludes: { '/api/check': ['./node_modules/@hyzyla/pdfium/dist/*.wasm'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ]
  },
}
export default config
