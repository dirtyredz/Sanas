import { beforeEach, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, raw: unknown) => unknown>(),
  overlay: {} as unknown,
  facade: {
    getChat: vi.fn(() => 'snapshot'),
    sendChat: vi.fn(async () => ({ accepted: true, turnId: 1 })),
    clearSteering: vi.fn(async () => 'steering'),
    addChatPin: vi.fn(async () => 'pinned'),
    removeChatPin: vi.fn(async () => 'unpinned'),
    subscribeChat: vi.fn(),
  },
  sendToOverlay: vi.fn(),
}))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: never) => h.handlers.set(channel, fn) },
}))
vi.mock('../../services/meetings', () => h.facade)
vi.mock('../../windows/overlay-window', () => ({
  isOverlaySender: (sender: unknown) => sender === h.overlay,
  sendToOverlay: h.sendToOverlay,
}))
import { IPC } from '@shared/ipc'
import { registerChatIpc } from './chat'

const unsubscribe = vi.fn()
let listener: (event: unknown) => void
beforeEach(() => {
  vi.clearAllMocks()
  h.handlers.clear()
  h.facade.subscribeChat.mockImplementation(((cb: (event: unknown) => void) => {
    listener = cb
    return unsubscribe
  }) as never)
})
const call = (channel: string, raw: unknown, sender = h.overlay): unknown =>
  h.handlers.get(channel)!({ sender }, raw)

it('validates and delegates each overlay command to the meetings facade', async () => {
  registerChatIpc()
  expect(call(IPC.ChatGet, 4)).toBe('snapshot')
  expect(h.facade.getChat).toHaveBeenCalledWith(4)
  await expect(call(IPC.ChatSend, { meetingId: 4, text: ' hi ', x: 1 })).resolves.toEqual({
    accepted: true,
    turnId: 1,
  })
  expect(h.facade.sendChat).toHaveBeenCalledWith({ meetingId: 4, text: 'hi' })
  await expect(call(IPC.ChatSteeringClear, 4)).resolves.toBe('steering')
  expect(h.facade.clearSteering).toHaveBeenCalledWith(4)
  await expect(call(IPC.ChatPinAdd, { meetingId: 4, text: 'note' })).resolves.toBe('pinned')
  expect(h.facade.addChatPin).toHaveBeenCalledWith({ meetingId: 4, text: 'note' })
  await expect(call(IPC.ChatPinRemove, { meetingId: 4, pinId: 2 })).resolves.toBe('unpinned')
  expect(h.facade.removeChatPin).toHaveBeenCalledWith({ meetingId: 4, pinId: 2 })
})

it('refuses every chat command from a window that is not the overlay', () => {
  registerChatIpc()
  const library = {}
  for (const [channel, raw] of [
    [IPC.ChatGet, 4],
    [IPC.ChatSend, { meetingId: 4, text: 'hi' }],
    [IPC.ChatSteeringClear, 4],
    [IPC.ChatPinAdd, { meetingId: 4, text: 'note' }],
    [IPC.ChatPinRemove, { meetingId: 4, pinId: 2 }],
  ] as const)
    expect(() => call(channel, raw, library)).toThrow(/only available in the overlay/)
  for (const fn of Object.values(h.facade))
    if (fn !== h.facade.subscribeChat) expect(fn).not.toHaveBeenCalled()
})

it('rejects malformed payloads before the facade sees them', () => {
  registerChatIpc()
  expect(() => call(IPC.ChatGet, 0)).toThrow()
  expect(() => call(IPC.ChatSend, { meetingId: 4, text: '  ' })).toThrow()
  expect(() => call(IPC.ChatPinRemove, { meetingId: 4, pinId: -1 })).toThrow()
  expect(h.facade.getChat).not.toHaveBeenCalled()
  expect(h.facade.sendChat).not.toHaveBeenCalled()
  expect(h.facade.removeChatPin).not.toHaveBeenCalled()
})

it('forwards chat events to the overlay only, until unsubscribed', () => {
  const teardown = registerChatIpc()
  const event = { meetingId: 4, seq: 1, kind: 'reset' }
  listener(event)
  expect(h.sendToOverlay).toHaveBeenCalledWith(IPC.ChatEvent, event)
  teardown()
  expect(unsubscribe).toHaveBeenCalledOnce()
})

const TOKEN = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'
it('delegates an attachment-only send and returns an expired-attachment reply unchanged', async () => {
  registerChatIpc()
  await call(IPC.ChatSend, { meetingId: 4, text: '', attachmentToken: TOKEN })
  expect(h.facade.sendChat).toHaveBeenCalledWith({ meetingId: 4, text: '', attachmentToken: TOKEN })
  const expired = { accepted: false, reason: 'attachment-expired', message: 'Gone.' }
  h.facade.sendChat.mockResolvedValueOnce(expired as never)
  await expect(
    call(IPC.ChatSend, { meetingId: 4, text: 'hi', attachmentToken: TOKEN }),
  ).resolves.toBe(expired)
})

it('refuses a send with an attachment from a window that is not the overlay', () => {
  registerChatIpc()
  expect(() => call(IPC.ChatSend, { meetingId: 4, text: '', attachmentToken: TOKEN }, {})).toThrow(
    /only available in the overlay/,
  )
  expect(h.facade.sendChat).not.toHaveBeenCalled()
})
