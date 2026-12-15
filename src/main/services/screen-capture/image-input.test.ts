import { describe, expect, it, vi } from 'vitest'
import { MAX_AREA, MAX_BYTES, MAX_EDGE, type EncodableImage } from './encode'
import {
  MAX_INPUT_BYTES,
  createImageInput,
  fileLabel,
  readImageHeader,
  type PickedFile,
} from './image-input'

/** A fake image whose encoded size is bytes-per-pixel × area, per format. */
class FakeImage implements EncodableImage {
  constructor(
    private width: number,
    private height: number,
    private bytes: { png: number; jpeg: number } = { png: 0.5, jpeg: 0.25 },
  ) {}
  getSize() {
    return { width: this.width, height: this.height }
  }
  isEmpty() {
    return this.width === 0 || this.height === 0
  }
  resize(o: { width: number; height: number }): this {
    return new FakeImage(o.width, o.height, this.bytes) as this
  }
  toPNG() {
    return Buffer.alloc(Math.ceil(this.width * this.height * this.bytes.png))
  }
  toJPEG() {
    return Buffer.alloc(Math.ceil(this.width * this.height * this.bytes.jpeg))
  }
}

function pngBytes(width: number, height: number): Uint8Array {
  const b = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0)
  b.writeUInt32BE(13, 8)
  b.write('IHDR', 12, 'ascii')
  b.writeUInt32BE(width, 16)
  b.writeUInt32BE(height, 20)
  return b
}

/** SOI, an APP0 segment, then an SOF0 segment (height before width). */
function jpegBytes(width: number, height: number, fill = 0): Uint8Array {
  const parts: number[] = [
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    ...Array.from({ length: 14 }, () => 0),
  ]
  for (let i = 0; i < fill; i++) parts.push(0xff)
  parts.push(0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff)
  parts.push(...Array.from({ length: 10 }, () => 0))
  return Uint8Array.from(parts)
}

const NOT_IMAGE = 'Only PNG and JPEG images can be attached.'

describe('readImageHeader', () => {
  it('reads a PNG IHDR', () => {
    expect(readImageHeader(pngBytes(640, 480))).toEqual({
      mediaType: 'image/png',
      width: 640,
      height: 480,
    })
  })

  it('reads a JPEG start-of-frame (height precedes width)', () => {
    expect(readImageHeader(jpegBytes(1920, 1080))).toEqual({
      mediaType: 'image/jpeg',
      width: 1920,
      height: 1080,
    })
  })

  it('tolerates fill bytes before a marker', () => {
    expect(readImageHeader(jpegBytes(300, 200, 3))).toEqual({
      mediaType: 'image/jpeg',
      width: 300,
      height: 200,
    })
  })

  it('rejects GIF and random bytes', () => {
    expect(() => readImageHeader(Buffer.from('GIF89a' + 'x'.repeat(40)))).toThrow(NOT_IMAGE)
    expect(() => readImageHeader(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(NOT_IMAGE)
    expect(() => readImageHeader(new Uint8Array(0))).toThrow(NOT_IMAGE)
  })

  it('rejects a PNG whose first chunk is not IHDR', () => {
    const b = Buffer.from(pngBytes(10, 10))
    b.write('IDAT', 12, 'ascii')
    expect(() => readImageHeader(b)).toThrow(/couldn't be read/)
  })

  it('rejects a truncated JPEG with no start-of-frame', () => {
    const b = jpegBytes(10, 10).slice(0, 20)
    expect(() => readImageHeader(b)).toThrow(/couldn't be read/)
  })

  it('rejects a zero dimension', () => {
    expect(() => readImageHeader(pngBytes(0, 100))).toThrow(/couldn't be read/)
    expect(() => readImageHeader(jpegBytes(100, 0))).toThrow(/couldn't be read/)
  })

  it('refuses more than 50 megapixels but accepts exactly 50', () => {
    expect(() => readImageHeader(pngBytes(10000, 5001))).toThrow(/50 megapixels/)
    expect(readImageHeader(pngBytes(10000, 5000))).toMatchObject({ width: 10000, height: 5000 })
  })
})

function file(
  bytes: Uint8Array,
  over: Partial<PickedFile> = {},
): PickedFile & {
  read: ReturnType<typeof vi.fn>
} {
  return {
    name: 'shot.png',
    size: bytes.length,
    read: vi.fn(async () => bytes),
    ...over,
  } as PickedFile & { read: ReturnType<typeof vi.fn> }
}

function input(picked: PickedFile | null, decoded: FakeImage = new FakeImage(100, 100)) {
  const decode = vi.fn(() => decoded)
  const readClipboard = vi.fn(() => decoded)
  const api = createImageInput({ pickFile: async () => picked, readClipboard, decode })
  return { api, decode, readClipboard }
}

describe('createImageInput.pickFile', () => {
  it('resolves null when the owner cancels', async () => {
    const { api, decode } = input(null)
    expect(await api.pickFile()).toBeNull()
    expect(decode).not.toHaveBeenCalled()
  })

  it('refuses an oversized file before reading it', async () => {
    const f = file(pngBytes(10, 10), { size: MAX_INPUT_BYTES + 1 })
    const { api, decode } = input(f)
    await expect(api.pickFile()).rejects.toThrow(/larger than 20 MB/)
    expect(f.read).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })

  it('refuses when the bytes read exceed the limit', async () => {
    const f = file(new Uint8Array(MAX_INPUT_BYTES + 1), { size: 10 })
    const { api, decode } = input(f)
    await expect(api.pickFile()).rejects.toThrow(/larger than 20 MB/)
    expect(decode).not.toHaveBeenCalled()
  })

  it('rejects non-image bytes before decoding', async () => {
    const { api, decode } = input(file(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])))
    await expect(api.pickFile()).rejects.toThrow(NOT_IMAGE)
    expect(decode).not.toHaveBeenCalled()
  })

  it('fits a large image into the assistant limits and labels it with the file name only', async () => {
    const { api, decode } = input(
      file(pngBytes(4000, 3000), { name: 'C:\\Users\\x\\shot.png' }),
      new FakeImage(4000, 3000, { png: 1, jpeg: 0.5 }),
    )
    const out = await api.pickFile()
    expect(decode).toHaveBeenCalledOnce()
    expect(out).not.toBeNull()
    expect(out!.source).toBe('file')
    expect(out!.label).toBe('shot.png')
    expect(Math.max(out!.width, out!.height)).toBeLessThanOrEqual(MAX_EDGE)
    expect(out!.width * out!.height).toBeLessThanOrEqual(MAX_AREA)
  })

  it('throws "too detailed" when no encoding fits', async () => {
    const { api } = input(
      file(pngBytes(1200, 800)),
      new FakeImage(1200, 800, { png: 50, jpeg: 40 }),
    )
    await expect(api.pickFile()).rejects.toThrow('too detailed')
  })

  it('uses JPEG within MAX_BYTES when PNG is too big', async () => {
    const { api } = input(
      file(pngBytes(1200, 800)),
      new FakeImage(1200, 800, { png: 4, jpeg: 0.5 }),
    )
    const out = await api.pickFile()
    expect(out!.image.mediaType).toBe('image/jpeg')
    expect(Buffer.from(out!.image.base64, 'base64').length).toBeLessThanOrEqual(MAX_BYTES)
  })

  it('rejects an image that decodes to empty', async () => {
    const { api } = input(file(pngBytes(100, 100)), new FakeImage(0, 0))
    await expect(api.pickFile()).rejects.toThrow(/couldn't be read/)
  })
})

describe('createImageInput.paste', () => {
  it('rejects an empty clipboard', () => {
    const { api } = input(null, new FakeImage(0, 0))
    expect(() => api.paste()).toThrow('The clipboard has no image — copy one, then paste again.')
  })

  it('rejects a clipboard image over 50 megapixels', () => {
    const { api } = input(null, new FakeImage(10000, 5001))
    expect(() => api.paste()).toThrow(/50 megapixels/)
  })

  it('returns a clipboard capture', () => {
    const { api } = input(null, new FakeImage(800, 600))
    expect(api.paste()).toMatchObject({ source: 'clipboard', label: 'Pasted image' })
  })
})

describe('fileLabel', () => {
  it('strips folders of either separator', () => {
    expect(fileLabel('C:\\a\\b\\pic.png')).toBe('pic.png')
    expect(fileLabel('/a/b/pic.jpg')).toBe('pic.jpg')
  })

  it('bounds long names to 80 chars ending with an ellipsis', () => {
    const label = fileLabel('x'.repeat(200) + '.png')
    expect(label).toHaveLength(80)
    expect(label.endsWith('…')).toBe(true)
  })
})
