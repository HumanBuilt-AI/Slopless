import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { BrandMark } from '../src/app/brand-mark'

async function exportIcons() {
  const base = 'public/brand/slopless'
  await mkdir('public/brand', { recursive: true })
  const paths = renderToStaticMarkup(<BrandMark />).replace(/^<svg[^>]+>|<\/svg>$/g, '')
  for (const [variant, ink, paper] of [
    ['', '#ffffff', '#101532'],
    ['-light', '#101532', '#ffffff'],
    ['-transparent', '#101532', ''],
  ]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 128 128" fill="${ink}"><title>Slopless</title>${paper ? '<rect width="128" height="128" fill="' + paper + '"/>' : ''}<g transform="translate(14 14)">${paths}</g></svg>`
    await writeFile(base + variant + '.svg', svg)
    for (const px of [1024, 512, 256])
      await sharp(Buffer.from(svg))
        .resize(px)
        .png()
        .toFile(base + variant + '-' + px + '.png')
    // iPhones round the corners themselves and need an icon with no transparency.
    if (!variant)
      await sharp(Buffer.from(svg))
        .resize(180)
        .flatten({ background: paper })
        .png()
        .toFile('src/app/apple-icon.png')
  }
}
exportIcons().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
