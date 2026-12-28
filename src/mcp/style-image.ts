import sharp from 'sharp'
export async function styleImage(bytes: Buffer, size = 1024) {
  const data = await sharp(bytes)
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: size > 880 ? 91 : 82 })
    .toBuffer()
  return data.toString('base64')
}
