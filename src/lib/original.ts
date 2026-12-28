import { SaxesParser } from 'saxes'
import sharp from 'sharp'
import { Problem, type Original } from './model'

// Originals can be opened outside Slopless. Accept only static vector primitives,
// never external resources, links, styling languages, scripts or XML directives.
function staticVector(data: Buffer) {
  const reject = (): never => {
    throw new Problem(
      422,
      'Choose a valid PNG, JPEG, WebP or static SVG with outlined shapes and no links, styles or scripts.',
    )
  }
  if (data.length > 1024 * 1024) reject()
  const parser = new SaxesParser()
  let count = 0
  parser.on('error', reject)
  parser.on('doctype', reject)
  parser.on('processinginstruction', reject)
  parser.on('xmldecl', ({ encoding }) => {
    if (encoding && !/^utf-8$/i.test(encoding)) reject()
  })
  parser.on('opentag', ({ name, attributes }) => {
    if (
      ++count > 10000 ||
      (count === 1 && name !== 'svg') ||
      !/^(svg|g|path|rect|circle|ellipse|polygon|polyline|line|title|desc|defs|linearGradient|radialGradient|stop|clipPath)$/.test(
        name,
      )
    )
      reject()
    for (const [key, value] of Object.entries(attributes)) {
      if (key === 'xmlns' && value === 'http://www.w3.org/2000/svg') continue
      if (
        !/^(id|width|height|viewBox|preserveAspectRatio|d|points|x|y|x1|x2|y1|y2|cx|cy|rx|ry|r|transform|opacity|fill|fill-rule|fill-opacity|stroke|stroke-width|stroke-opacity|stroke-linecap|stroke-linejoin|stroke-miterlimit|clip-path|clip-rule|offset|stop-color|stop-opacity|gradientUnits|gradientTransform|version)$/.test(
          key,
        )
      )
        reject()
      if (
        !/^[\w\s.,#+%-]+$/.test(value) &&
        !/^url\(#[\w-]+\)$/.test(value) &&
        !/^(?:(?:matrix|translate|scale|rotate|skewX|skewY|rgb|rgba)\([0-9., eE+%-]+\)\s*)+$/.test(
          value,
        )
      )
        reject()
    }
  })
  try {
    parser.write(new TextDecoder('utf-8', { fatal: true }).decode(data)).close()
  } catch {
    reject()
  }
}

export async function originalFormat(bytes: Buffer): Promise<Original> {
  if (!bytes.length || bytes.length > 4194304) throw new Problem(422, 'Choose a file up to 4 MB.')
  // Check markup before any native renderer sees it.
  const head = bytes.subarray(0, 12).toString('hex')
  const kind = head.startsWith('ffd8ff')
    ? 'jpeg'
    : head.startsWith('89504e470d0a1a0a')
      ? 'png'
      : /^52494646.{8}57454250/.test(head)
        ? 'webp'
        : 'svg'
  if (kind === 'svg') staticVector(bytes)
  try {
    const meta = await sharp(bytes, { limitInputPixels: 24000000, failOn: 'warning' }).metadata()
    if (meta.format !== kind || (meta.pages ?? 1) > 1 || meta.width * meta.height > 24000000)
      throw Error()
    // Metadata alone can succeed on a truncated image. Force a bounded decode.
    await sharp(bytes, { limitInputPixels: 24000000, failOn: 'warning' })
      .resize(8, 8)
      .raw()
      .toBuffer()
    return kind === 'jpeg' ? 'jpg' : kind
  } catch {
    throw new Problem(422, 'Choose a valid still image under 24 megapixels.')
  }
}
