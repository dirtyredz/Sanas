import { describe, expect, it, vi } from 'vitest'
import { WINDOW_CHOICES_MAX, WINDOW_CHOICE_TTL_MS } from '@shared/live-controls/capture'
import type { EncodableImage } from './encode'
import { WindowSources, type WindowSource } from './window-sources'

class FakeImage implements EncodableImage {
  constructor(
    private width: number,
    private height: number,
  ) {}
  getSize() {
    return { width: this.width, height: this.height }
  }
  isEmpty() {
    return this.width === 0 || this.height === 0
  }
  resize(o: { width: number; height: number }): this {
    return new FakeImage(o.width, o.height) as this
  }
  toPNG() {
    return Buffer.alloc(Math.ceil(this.width * this.height * 0.1))
  }
  toJPEG() {
    return Buffer.alloc(Math.ceil(this.width * this.height * 0.05))
  }
}

// window-sources imports desktop.ts, which imports electron; only withDeadline is used here.
vi.mock('electron', () => ({ desktopCapturer: {}, screen: {} }))

const GONE = 'That window is no longer available — choose it again.'

function src(id: string, name: string, width = 800, height = 600): WindowSource<FakeImage> {
  return { id, name, thumbnail: new FakeImage(width, height) }
}

function setup(initial: WindowSource<FakeImage>[], own: string[] = []) {
  let sources = initial
  let time = 1_000
  let n = 0
  const getSources = vi.fn(async () => sources)
  const ws = new WindowSources<FakeImage>({
    getSources,
    ownSourceIds: () => own,
    now: () => time,
    newToken: () => `t${++n}`,
  })
  return {
    ws,
    getSources,
    setSources: (s: WindowSource<FakeImage>[]) => (sources = s),
    advance: (ms: number) => (time += ms),
  }
}

describe('WindowSources.list', () => {
  it('excludes Sanas windows and blank titles', async () => {
    const { ws } = setup(
      [src('a', 'Editor'), src('own', 'Sanas'), src('b', '   '), src('c', 'Browser')],
      ['own'],
    )
    const list = await ws.list()
    expect(list.map((w) => w.title)).toEqual(['Editor', 'Browser'])
  })

  it('caps the list at WINDOW_CHOICES_MAX', async () => {
    const many = Array.from({ length: 40 }, (_, i) => src(`id${i}`, `Window ${i}`))
    const { ws } = setup(many)
    expect(await ws.list()).toHaveLength(WINDOW_CHOICES_MAX)
  })

  it('bounds long titles to 120 characters', async () => {
    const { ws } = setup([src('a', 'w'.repeat(300))])
    const [choice] = await ws.list()
    expect(choice.title).toHaveLength(120)
    expect(choice.title.endsWith('…')).toBe(true)
  })
})

describe('WindowSources.acquire', () => {
  it('captures exactly the chosen window at the capture size', async () => {
    const { ws, getSources } = setup([src('a', 'One', 400, 300), src('b', 'Two', 640, 480)])
    const list = await ws.list()
    const out = await ws.acquire(list[1].token)
    expect(out).toMatchObject({ source: 'window', label: 'Two', width: 640, height: 480 })
    expect(getSources).toHaveBeenLastCalledWith({
      types: ['window'],
      thumbnailSize: { width: 1568, height: 1568 },
      fetchWindowIcons: false,
    })
  })

  it('expires a token after the TTL without capturing', async () => {
    const { ws, getSources, advance } = setup([src('a', 'One')])
    const [w] = await ws.list()
    advance(WINDOW_CHOICE_TTL_MS)
    await expect(ws.acquire(w.token)).rejects.toThrow(/That window is no longer available/)
    expect(getSources).toHaveBeenCalledTimes(1)
  })

  it('still works one millisecond before the TTL', async () => {
    const { ws, advance } = setup([src('a', 'One')])
    const [w] = await ws.list()
    advance(WINDOW_CHOICE_TTL_MS - 1)
    await expect(ws.acquire(w.token)).resolves.toMatchObject({ label: 'One' })
  })

  it('a token is single-use', async () => {
    const { ws } = setup([src('a', 'One')])
    const [w] = await ws.list()
    await expect(ws.acquire(w.token)).resolves.toMatchObject({ label: 'One' })
    await expect(ws.acquire(w.token)).rejects.toThrow(GONE)
  })

  it('a new list replaces earlier tokens', async () => {
    const { ws } = setup([src('a', 'One')])
    const [old] = await ws.list()
    await ws.list()
    await expect(ws.acquire(old.token)).rejects.toThrow(/no longer available/)
  })

  it('fails visibly when the window vanished', async () => {
    const { ws, setSources } = setup([src('a', 'One')])
    const [w] = await ws.list()
    setSources([src('z', 'Other')])
    await expect(ws.acquire(w.token)).rejects.toThrow(GONE)
  })

  it('rejects an empty thumbnail', async () => {
    const { ws, setSources } = setup([src('a', 'One')])
    const [w] = await ws.list()
    setSources([src('a', 'One', 0, 0)])
    await expect(ws.acquire(w.token)).rejects.toThrow(/empty capture/)
  })

  it('clear() invalidates every token', async () => {
    const { ws } = setup([src('a', 'One'), src('b', 'Two')])
    const list = await ws.list()
    ws.clear()
    for (const w of list) await expect(ws.acquire(w.token)).rejects.toThrow(GONE)
  })
})
