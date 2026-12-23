// WebKit cannot sample a CSS backdrop with an SVG displacement map.
// Warp the background dashes in their shader and only rasterize overlapping artwork.
export const glassLenses = new Set<HTMLElement>()

export function refractSurface(surface: HTMLElement, depth: number) {
  const opaque = matchMedia(
    '(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)',
  )
  let stop: (() => void) | undefined
  function update() {
    stop?.()
    stop = undefined
    glassLenses.delete(surface)
    surface.removeAttribute('data-lens')
    if (opaque.matches) return
    surface.setAttribute('data-lens', '')
    glassLenses.add(surface)
    if (surface.classList.contains('pick-bar')) stop = refractArtwork(surface, depth)
  }
  update()
  opaque.addEventListener('change', update)
  return () => {
    opaque.removeEventListener('change', update)
    glassLenses.delete(surface)
    surface.removeAttribute('data-lens')
    stop?.()
  }
}

// Inverse mapping for a capsule. The flat center has no displacement.
// The normal follows the curved end caps as well as the two straight edges.
export function lensMap(width: number, height: number, depth: number) {
  const map = new Uint32Array(width * height)
  const radius = height / 2
  const bevel = Math.min(14, radius * 0.48)
  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - radius
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - Math.max(radius, Math.min(width - radius, x + 0.5))
      const distance = Math.hypot(dx, dy)
      const t = Math.max(0, 1 - Math.max(0, radius - distance) / bevel)
      const bend = (t * t * Math.min(depth / 2, radius * 0.65)) / Math.max(1, distance)
      map[y * width + x] = Math.round(y - dy * bend) * width + Math.round(x - dx * bend)
    }
  }
  return map
}

function refractArtwork(surface: HTMLElement, depth: number) {
  const grid = surface.closest('.choose')?.querySelector('.pick-grid')
  if (!grid) return
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx?.roundRect) return
  canvas.className = 'refracted-art'
  canvas.setAttribute('aria-hidden', 'true')
  surface.prepend(canvas)

  // One sample per CSS pixel, independent of phone screen density.
  let map: Uint32Array
  let output: ImageData
  let pixels: Uint32Array
  let frame = 0
  const images = new Set<HTMLImageElement>()
  const paint = () => {
    frame = 0
    const box = surface.getBoundingClientRect()
    const w = Math.round(box.width),
      h = Math.round(box.height)
    if (!w || !h) return
    if (!map || w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
      map = lensMap(w, h, depth)
      output = ctx.createImageData(w, h)
      pixels = new Uint32Array(output.data.buffer)
    }
    ctx.clearRect(0, 0, w, h)
    let painted = false
    for (const img of images) {
      if (!img.complete || !img.naturalWidth) continue
      const rect = img.getBoundingClientRect()
      if (
        rect.bottom <= box.top ||
        rect.top >= box.bottom ||
        rect.right <= box.left ||
        rect.left >= box.right
      )
        continue
      // Mirror the thumbnails' object-fit: contain and rounded clip.
      const x = rect.left - box.left,
        y = rect.top - box.top
      const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
      const iw = img.naturalWidth * scale,
        ih = img.naturalHeight * scale
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, rect.width, rect.height, 19)
      ctx.clip()
      ctx.drawImage(img, x + (rect.width - iw) / 2, y + (rect.height - ih) / 2, iw, ih)
      ctx.restore()
      painted = true
    }
    if (!painted) return
    const input = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer)
    for (let i = 0; i < map.length; i++) pixels[i] = input[map[i]]
    ctx.putImageData(output, 0, 0)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  const visible = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const img = entry.target as HTMLImageElement
      if (entry.isIntersecting) images.add(img)
      else images.delete(img)
    }
    schedule()
  })
  const track = () => {
    visible.disconnect()
    images.clear()
    // Artwork only renders same-origin examples or local object URLs.
    grid.querySelectorAll('.thumb img').forEach((img) => visible.observe(img))
    schedule()
  }
  const changes = new MutationObserver(track)
  changes.observe(grid, { childList: true, subtree: true })
  const resize = new ResizeObserver(schedule)
  resize.observe(surface)
  resize.observe(grid)
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  grid.addEventListener('load', schedule, true)
  track()
  return () => {
    cancelAnimationFrame(frame)
    visible.disconnect()
    changes.disconnect()
    resize.disconnect()
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    grid.removeEventListener('load', schedule, true)
    canvas.remove()
  }
}
