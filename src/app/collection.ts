import { unzipSync } from 'fflate'
import { clips, clipTypes } from '@/lib/model'
import { smaller } from './clip'

const types: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ...Object.fromEntries(clips.map((c) => [c, clipTypes[c]])),
}
const zipLimit = 300 * 1024 * 1024
const fileLimit = 40 * 1024 * 1024
export const collectionLimit = 200

const typeOf = (name: string) => types[/\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? '']
// Skips folders, hidden files and the copies macOS adds to a .zip.
const usable = (path: string) =>
  !!typeOf(path) && !path.split('/').some((part) => part.startsWith('.') || part === '__MACOSX')

// Turns a folder, a .zip or loose files into images ready for the usual upload form.
export async function collect(chosen: File[]) {
  const found: File[] = []
  let left = 0,
    unpacked = 0
  const add = (file: File) => {
    if (found.length < collectionLimit) found.push(file)
    else left++
  }
  for (const file of chosen) {
    if (/\.zip$/i.test(file.name)) {
      if (file.size > zipLimit) throw Error('Choose a .zip up to 300 MB, or split it in two.')
      let count = 0
      let entries: Record<string, Uint8Array>
      try {
        entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
          filter: (entry) => {
            if (!usable(entry.name) || entry.originalSize > fileLimit) return false
            unpacked += entry.originalSize
            if (++count <= collectionLimit && unpacked < 2 * zipLimit) return true
            left++
            return false
          },
        })
      } catch {
        throw Error('This .zip could not be opened. Unzip it and choose the folder instead.')
      }
      for (const [path, data] of Object.entries(entries))
        add(new File([new Uint8Array(data)], path.split('/').pop()!, { type: typeOf(path) }))
    } else if (usable(file.webkitRelativePath || file.name) && file.size <= fileLimit)
      add(file.type ? file : new File([file], file.name, { type: typeOf(file.name) }))
  }
  if (!found.length) throw Error('No images found. Choose PNG, JPEG, WebP or SVG files.')
  // Exports often hold originals larger than one upload allows.
  const files: File[] = []
  for (const file of found)
    files.push(
      /^image\/(png|jpeg|webp)$/.test(file.type)
        ? await smaller(file).then(
            (f) =>
              f === file ? f : new File([f], file.name.replace(/\.\w+$/, '.jpg'), { type: f.type }),
            // The upload form names any file it has to skip.
            () => file,
          )
        : file,
    )
  return { files, left }
}
