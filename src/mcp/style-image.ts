import sharp from 'sharp'

async function encode(bytes: Buffer, size: number) {
  const { data, info } = await sharp(bytes)
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: size > 880 ? 91 : 82 })
    .toBuffer({ resolveWithObject: true })
  return { data: data.toString('base64'), width: info.width, height: info.height }
}

export async function styleImage(bytes: Buffer, size = 1024) {
  return (await encode(bytes, size)).data
}

// Steps the image down until its encoded text fits the budget. The smallest step always goes out.
export async function fitImage(bytes: Buffer, size: number, budget: number) {
  const steps = [size, ...[1600, 1200, 880, 600, 360].filter((step) => step < size)]
  let image = await encode(bytes, size)
  for (const step of steps.slice(1)) {
    if (image.data.length <= budget) break
    image = await encode(bytes, step)
  }
  return image
}
