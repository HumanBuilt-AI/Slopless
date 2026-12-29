import sharp, { type Sharp } from 'sharp'

const n = 96
export const gridArea = n * n

// Work on the same small grid for captures and saved images. Measure tone,
// palette and where edges fall. These measurements cannot identify a font or author.
export async function measurePixels(image: Sharp) {
  const pixels = await image
    .rotate()
    .flatten({ background: '#fff' })
    .resize(n, n, { fit: 'fill' })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer()
  const lanes = [0, 0, 0]
  // Quantize RGB into 512 bins. Only return summaries, never the raw pixels.
  const bins = new Map<number, number>()
  let blue = 0,
    violet = 0,
    light = 0,
    dark = 0
  const min = [255, 255, 255],
    max = [0, 0, 0]
  for (let i = 0; i < pixels.length; i += 3) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    const bin = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
    bins.set(bin, (bins.get(bin) ?? 0) + 1)
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (y > 190) light++
    if (y < 75) dark++
    if (b > 145 && b - g > 50 && b - r > 25) {
      if (g - r > 15) blue++
      if (r - g > 25) violet++
    }
    const x = (i / 3) % n
    for (let c = 0; c < 3; c++) {
      const v = pixels[i + c]
      min[c] = Math.min(min[c], v)
      max[c] = Math.max(max[c], v)
      const dx = x ? Math.abs(v - pixels[i + c - 3]) : 0
      const dy = i >= n * 3 ? Math.abs(v - pixels[i + c - 3 * n]) : 0
      lanes[Math.floor(x / 32)] += dx + dy
    }
  }
  const percent = (v: number) => Math.round((100 * v) / gridArea)
  const total = lanes.reduce((a, b) => a + b, 0)
  return {
    bins,
    blank: max.every((v, c) => v - min[c] < 4),
    color: {
      dominant: [...bins]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([key, area]) => ({
          swatch:
            '#' +
            Buffer.from([key >> 6, (key >> 3) & 7, key & 7].map((v) => v * 32 + 16)).toString(
              'hex',
            ),
          percent: percent(area),
        }))
        .filter((bin) => bin.percent > 0),
      light: percent(light),
      dark: percent(dark),
      blue: percent(blue),
      violet: percent(violet),
    },
    edge_share: lanes.map((v) => Math.round((100 * v) / (total || 1))),
  }
}

export type Pixels = Omit<Awaited<ReturnType<typeof measurePixels>>, 'bins'> & {
  // Only a capture sent inside the call keeps these. They compare its palette with a reference.
  bins?: Map<number, number>
}

export async function readPixels(bytes: Buffer): Promise<Pixels> {
  try {
    const header = bytes.subarray(0, 8).toString('hex')
    if (!header.startsWith('ffd8ff') && header !== '89504e470d0a1a0a') throw Error()
    const image = sharp(bytes, { limitInputPixels: 12_000_000, failOn: 'warning' })
    const meta = await image.metadata()
    if (
      !['jpeg', 'png'].includes(meta.format) ||
      (meta.pages ?? 1) !== 1 ||
      Math.min(meta.width, meta.height) < 48
    )
      throw Error()
    return await measurePixels(image)
  } catch {
    throw Error('Use a single valid PNG or JPEG, at least 48px per side and at most 12 megapixels.')
  }
}
