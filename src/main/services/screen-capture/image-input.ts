import { acquired, type AcquiredCapture, type EncodableImage, type Size } from './encode'

// Images the owner gives the agent directly: a PNG/JPEG file chosen in main's picker, or the
// clipboard image read by main on an explicit paste. Inputs are checked from their header
// before anything is decoded, then go through the same encoding as a screen capture (1,568 px
// long edge, 1.15 MP, 2 MiB). The file's path never leaves this module; only its name does.

/** Largest file read at all, and the largest decoded area accepted (checked from the header). */
export const MAX_INPUT_BYTES = 20 * 1024 * 1024
export const MAX_INPUT_PIXELS = 50_000_000
const MAX_LABEL_CHARS = 80

export interface ImageHeader extends Size {
  mediaType: 'image/png' | 'image/jpeg'
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const NOT_AN_IMAGE = 'Only PNG and JPEG images can be attached.'
const UNREADABLE = "That image couldn't be read — it may be damaged."

/** The format and pixel size from a PNG IHDR or a JPEG start-of-frame, without decoding. */
export function readImageHeader(bytes: Uint8Array): ImageHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length >= 24 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) {
    if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') throw new Error(UNREADABLE)
    return checked('image/png', view.getUint32(16), view.getUint32(20))
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) throw new Error(UNREADABLE)
      const marker = bytes[i + 1]
      if (marker === 0xff) {
        i += 1 // fill byte
        continue
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        i += 2 // standalone marker
        continue
      }
      const length = view.getUint16(i + 2)
      if (isStartOfFrame(marker)) {
        if (i + 8 >= bytes.length) break
        return checked('image/jpeg', view.getUint16(i + 7), view.getUint16(i + 5))
      }
      if (length < 2) throw new Error(UNREADABLE)
      i += 2 + length
    }
    throw new Error(UNREADABLE)
  }
  throw new Error(NOT_AN_IMAGE)
}

function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
}

function checked(mediaType: ImageHeader['mediaType'], width: number, height: number): ImageHeader {
  checkInputSize({ width, height })
  return { mediaType, width, height }
}

/** Refuses an empty or oversized image before it is decoded or resized. */
export function checkInputSize({ width, height }: Size): void {
  if (!(width > 0) || !(height > 0)) throw new Error(UNREADABLE)
  if (width * height > MAX_INPUT_PIXELS)
    throw new Error('That image is too large to attach — use one under 50 megapixels.')
}

/** A file the owner chose in main's picker. `read` is called only after `size` passed. */
export interface PickedFile {
  name: string
  size: number
  read(): Promise<Uint8Array>
}

export interface ImageInputDeps<I extends EncodableImage = EncodableImage> {
  /** Main's PNG/JPEG picker; null when the owner cancelled. */
  pickFile(): Promise<PickedFile | null>
  /** The clipboard's image (empty when it holds none). */
  readClipboard(): I
  decode(bytes: Uint8Array): I
}

export interface ImageInput {
  /** Null when the owner cancelled the picker. */
  pickFile(): Promise<AcquiredCapture | null>
  paste(): AcquiredCapture
}

export function createImageInput<I extends EncodableImage>(deps: ImageInputDeps<I>): ImageInput {
  return {
    pickFile: async () => {
      const file = await deps.pickFile()
      if (!file) return null
      if (file.size > MAX_INPUT_BYTES)
        throw new Error('That image is larger than 20 MB — choose a smaller one.')
      const bytes = await file.read()
      if (bytes.length > MAX_INPUT_BYTES)
        throw new Error('That image is larger than 20 MB — choose a smaller one.')
      readImageHeader(bytes)
      const image = deps.decode(bytes)
      if (image.isEmpty()) throw new Error(UNREADABLE)
      checkInputSize(image.getSize())
      return acquired(image, 'file', fileLabel(file.name))
    },
    paste: () => {
      const image = deps.readClipboard()
      if (image.isEmpty())
        throw new Error('The clipboard has no image — copy one, then paste again.')
      checkInputSize(image.getSize())
      return acquired(image, 'clipboard', 'Pasted image')
    },
  }
}

/** The file's name only (never its folder), bounded for the preview caption. */
export function fileLabel(name: string): string {
  const base = name.split(/[\\/]/).pop()?.trim() || 'Image'
  return base.length > MAX_LABEL_CHARS ? base.slice(0, MAX_LABEL_CHARS - 1) + '…' : base
}
