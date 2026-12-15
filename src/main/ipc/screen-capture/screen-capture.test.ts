import { beforeEach, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  overlay: { once: vi.fn() } as { once: ReturnType<typeof vi.fn> },
  facade: {
    captureScreen: vi.fn(async () => ({ accepted: true })),
    attachScreen: vi.fn(async () => 'screen'),
    attachWindow: vi.fn(async () => 'window'),
    attachImageFile: vi.fn(async () => 'file'),
    attachClipboardImage: vi.fn(async () => 'clipboard'),
    listCaptureDisplays: vi.fn(async () => 'displays'),
    listCaptureWindows: vi.fn(async () => 'windows'),
    discardScreen: vi.fn(async () => undefined),
    captureStatus: vi.fn(() => 'status'),
    screenRendererGone: vi.fn(),
  },
}))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: never) => h.handlers.set(channel, fn) },
}))
vi.mock('../../services/meetings', () => h.facade)
vi.mock('../../windows/overlay-window', () => ({
  isOverlaySender: (sender: unknown) => sender === h.overlay,
}))
import { IPC } from '@shared/ipc'
import { registerScreenCaptureIpc } from './screen-capture'

const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'

beforeEach(() => {
  vi.clearAllMocks()
  h.handlers.clear()
  h.overlay = { once: vi.fn() }
  registerScreenCaptureIpc()
})
const call = (channel: string, args: unknown[], sender: unknown = h.overlay): unknown =>
  h.handlers.get(channel)!({ sender }, ...args)

const OVERLAY_ONLY: [string, unknown[]][] = [
  [IPC.ScreenCaptureAttach, [4]],
  [IPC.ScreenCaptureAttachWindow, [4, UUID]],
  [IPC.ScreenCaptureAttachFile, [4]],
  [IPC.ScreenCaptureAttachClipboard, [4]],
  [IPC.ScreenCaptureDisplays, [4]],
  [IPC.ScreenCaptureWindows, [4]],
  [IPC.ScreenCaptureDiscard, [4, UUID]],
]

it('refuses every attachment channel from a window that is not the overlay', () => {
  const library = { once: vi.fn() }
  for (const [channel, args] of OVERLAY_ONLY)
    expect(() => call(channel, args, library)).toThrow(/only available in the overlay/)
  for (const [name, fn] of Object.entries(h.facade))
    if (name !== 'captureStatus') expect(fn).not.toHaveBeenCalled()
  expect(library.once).not.toHaveBeenCalled()
})

it('keeps capture and status readable from any window', async () => {
  const library = { once: vi.fn() }
  await expect(call(IPC.ScreenCapture, [4], library)).resolves.toEqual({ accepted: true })
  expect(h.facade.captureScreen).toHaveBeenCalledWith(4)
  expect(call(IPC.ScreenCaptureStatusGet, [], library)).toBe('status')
})

it('accepts only a UUID window token', () => {
  for (const bad of ['', 'abc', 'window:123:0', 42, null, undefined, {}])
    expect(() => call(IPC.ScreenCaptureAttachWindow, [4, bad])).toThrow('Invalid window choice.')
  expect(h.facade.attachWindow).not.toHaveBeenCalled()
})

it('takes an optional non-negative integer display id', () => {
  call(IPC.ScreenCaptureAttach, [4, undefined])
  call(IPC.ScreenCaptureAttach, [4, null])
  call(IPC.ScreenCaptureAttach, [4, 0])
  call(IPC.ScreenCaptureAttach, [4, 2])
  expect(h.facade.attachScreen.mock.calls).toEqual([
    [4, undefined],
    [4, undefined],
    [4, 0],
    [4, 2],
  ])
  h.facade.attachScreen.mockClear()
  for (const bad of [-1, 1.5, '2', NaN])
    expect(() => call(IPC.ScreenCaptureAttach, [4, bad])).toThrow('Invalid display choice.')
  expect(h.facade.attachScreen).not.toHaveBeenCalled()
})

it('rejects a bad meeting id and a bad discard token', () => {
  expect(() => call(IPC.ScreenCaptureAttach, [0])).toThrow()
  expect(() => call(IPC.ScreenCaptureDisplays, [0])).toThrow()
  expect(() => call(IPC.ScreenCaptureDiscard, [4, 'nope'])).toThrow(
    'Invalid screen attachment reference.',
  )
  expect(() => call(IPC.ScreenCaptureDiscard, [4, 7])).toThrow()
  expect(h.facade.attachScreen).not.toHaveBeenCalled()
  expect(h.facade.listCaptureDisplays).not.toHaveBeenCalled()
  expect(h.facade.discardScreen).not.toHaveBeenCalled()
})

it('delegates valid calls to the meetings facade with exact arguments', async () => {
  await expect(call(IPC.ScreenCaptureAttach, [4])).resolves.toBe('screen')
  expect(h.facade.attachScreen).toHaveBeenCalledWith(4, undefined)
  await call(IPC.ScreenCaptureAttach, [4, 2])
  expect(h.facade.attachScreen).toHaveBeenLastCalledWith(4, 2)
  await call(IPC.ScreenCaptureAttachWindow, [4, UUID])
  expect(h.facade.attachWindow).toHaveBeenCalledWith(4, UUID)
  await call(IPC.ScreenCaptureAttachFile, [4])
  expect(h.facade.attachImageFile).toHaveBeenCalledWith(4)
  await call(IPC.ScreenCaptureAttachClipboard, [4])
  expect(h.facade.attachClipboardImage).toHaveBeenCalledWith(4)
  await call(IPC.ScreenCaptureDisplays, [4])
  expect(h.facade.listCaptureDisplays).toHaveBeenCalledWith(4)
  await call(IPC.ScreenCaptureWindows, [4])
  expect(h.facade.listCaptureWindows).toHaveBeenCalledWith(4)
  await call(IPC.ScreenCaptureDiscard, [4, UUID])
  expect(h.facade.discardScreen).toHaveBeenCalledWith(4, UUID)
})

it('registers the draft holder once, however many attaching calls follow', async () => {
  expect(h.overlay.once).not.toHaveBeenCalled()
  await call(IPC.ScreenCaptureAttach, [4])
  await call(IPC.ScreenCaptureAttachFile, [4])
  await call(IPC.ScreenCaptureAttachClipboard, [4])
  await call(IPC.ScreenCaptureAttachWindow, [4, UUID])
  expect(h.overlay.once).toHaveBeenCalledTimes(1)
  expect(h.overlay.once).toHaveBeenCalledWith('destroyed', h.facade.screenRendererGone)
})
