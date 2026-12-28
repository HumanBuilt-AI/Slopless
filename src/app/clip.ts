import { clips, clipSeconds, clipTypes, type Clip } from '@/lib/model'

export const clipKind = (file: File): Clip | undefined =>
  clips.find((type) => clipTypes[type] === file.type)

// The server has no video decoder, so the browser takes the still that briefs and analysis use.
export async function still(file: File, type: Clip) {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  try {
    if (type === 'gif') {
      const image = new Image()
      image.src = url
      await image.decode().catch(() => {
        throw Error('This GIF could not be read.')
      })
      return await draw(image, image.naturalWidth, image.naturalHeight)
    }
    video.muted = true
    video.playsInline = true
    // Safari loads no frames for a video that is neither visible nor playing.
    video.autoplay = true
    await ready(video, 'loadeddata', () => (video.src = url))
    video.pause()
    // Some recorders leave the length out, which reads as Infinity. The size limit still applies.
    if (Number.isFinite(video.duration) && video.duration > clipSeconds + 0.5)
      throw Error(
        `This video is ${Math.round(video.duration)} seconds long. Choose one up to ${clipSeconds / 60} minutes.`,
      )
    // Many clips open on a blank or fading frame.
    await ready(video, 'seeked', () => (video.currentTime = Math.min(1, video.duration / 2)))
    return await draw(video, video.videoWidth, video.videoHeight)
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

// Finished posters can be larger than a hosted request allows.
export async function smaller(file: File) {
  if (file.size <= 4_000_000) return file
  const image = await createImageBitmap(file).catch(() => {
    throw Error('This image could not be read. Choose a PNG, JPEG or WebP.')
  })
  try {
    return await draw(image, image.width, image.height)
  } finally {
    image.close()
  }
}

function ready(video: HTMLVideoElement, event: string, start: () => void) {
  return new Promise<void>((resolve, reject) => {
    const fail = () =>
      reject(Error('Your browser can’t read this video. Try exporting it as an H.264 MP4.'))
    const timeout = setTimeout(fail, 20_000)
    const settle = (done: () => void) => () => {
      clearTimeout(timeout)
      done()
    }
    video.addEventListener(event, settle(resolve), { once: true })
    video.addEventListener('error', settle(fail), { once: true })
    start()
  })
}

async function draw(source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) throw Error('This file has no picture to show.')
  const scale = Math.min(1, 2400 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
  if (!blob) throw Error('This file could not be read.')
  return new File([blob], 'still.jpg', { type: 'image/jpeg' })
}
