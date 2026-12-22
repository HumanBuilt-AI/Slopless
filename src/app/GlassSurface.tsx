import { useEffect, useId, useRef, type HTMLAttributes } from 'react'
import { refractSurface } from './refraction'

// Adapted from React Bits Glass Surface (David Haz, see public/react-bits-license.txt).
// https://github.com/DavidHDev/react-bits/blob/c39f1f6/src/ts-default/Components/GlassSurface/GlassSurface.tsx
// Red and blue encode horizontal and vertical offsets. Neutral gray keeps the
// center still. Use one displacement pass so the artwork keeps its original hues.
function displacementMap(width: number, height: number, radius: number) {
  const edge = Math.min(9, Math.min(width, height) * 0.08)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <linearGradient id="x" x1="1" x2="0">
        <stop stop-color="#000"/><stop offset="1" stop-color="red"/>
      </linearGradient>
      <linearGradient id="y" x2="0" y1="1" y2="0">
        <stop stop-color="#000"/><stop offset="1" stop-color="blue"/>
      </linearGradient>
      <filter id="soft" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="${edge * 0.65}"/>
      </filter>
    </defs>
    <rect width="100%" height="100%" fill="url(#x)"/>
    <rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:difference"/>
    <rect x="${edge}" y="${edge}" width="${width - 2 * edge}" height="${height - 2 * edge}"
      rx="${Math.max(0, radius - edge)}" fill="#808080" filter="url(#soft)"/>
  </svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

type Props = HTMLAttributes<HTMLElement> & { as?: 'aside' | 'div'; depth: number }

export function GlassSurface({ as: Tag = 'div', depth, className, children, ...props }: Props) {
  const id = useId()
  const image = useRef<SVGFEImageElement>(null)
  useEffect(() => {
    const map = image.current
    const surface = map?.ownerSVGElement?.parentElement
    // WebKit and Gecko can accept URL syntax without rendering backdrop displacement.
    if (!map || !surface) return
    const filter = `url(#${id})`
    if (
      !/(Chrome|Chromium)\//.test(navigator.userAgent) ||
      !CSS.supports('backdrop-filter', filter)
    ) {
      return refractSurface(surface, depth)
    }
    const observer = new ResizeObserver(([entry]) => {
      const { inlineSize: width, blockSize: height } = entry.borderBoxSize[0]
      if (!width || !height) return
      const radius = parseFloat(getComputedStyle(surface).borderTopLeftRadius)
      map.setAttribute(
        'href',
        displacementMap(width, height, Math.min(radius, width / 2, height / 2)),
      )
      surface.style.setProperty('--refraction', filter)
    })
    observer.observe(surface, { box: 'border-box' })
    return () => {
      observer.disconnect()
      surface.style.removeProperty('--refraction')
    }
  }, [id, depth])

  return (
    <Tag {...props} className={`glass-surface ${className ?? ''}`}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={image} width="100%" height="100%" preserveAspectRatio="none" result="map" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={-depth}
            xChannelSelector="R"
            yChannelSelector="B"
          />
        </filter>
      </svg>
      {children}
    </Tag>
  )
}
