import { expect, it } from 'vitest'
import { requireChatPin, requireChatPinRemove, requireChatSend } from './chat-validation'

it('trims a chat message, strips extra payload and bounds it at 4000 characters', () => {
  expect(requireChatSend({ meetingId: 3, text: '  be brief  ', extra: 'x' })).toEqual({
    meetingId: 3,
    text: 'be brief',
  })
  expect(requireChatSend({ meetingId: 3, text: 'x'.repeat(4000) }).text).toHaveLength(4000)
  for (const raw of [
    null,
    [],
    'text',
    { meetingId: 0, text: 'hi' },
    { meetingId: -1, text: 'hi' },
    { meetingId: 1.5, text: 'hi' },
    { meetingId: '3', text: 'hi' },
    { meetingId: 3 },
    { meetingId: 3, text: 42 },
    { meetingId: 3, text: '' },
    { meetingId: 3, text: ' \n\t ' },
    { meetingId: 3, text: 'x'.repeat(4001) },
  ])
    expect(() => requireChatSend(raw)).toThrow()
})
it('never echoes the private message in a rejection', () => {
  expect(() => requireChatSend({ meetingId: 3, text: 'secret '.repeat(700) })).toThrow(
    /^Text must be at most 4000 characters\.$/,
  )
})
it('bounds pinned notes and requires positive meeting and pin ids', () => {
  expect(requireChatPin({ meetingId: 2, text: ' use metric ' })).toEqual({
    meetingId: 2,
    text: 'use metric',
  })
  expect(requireChatPin({ meetingId: 2, text: 'x'.repeat(2000) }).text).toHaveLength(2000)
  for (const raw of [
    { meetingId: 2, text: '   ' },
    { meetingId: 2, text: 'x'.repeat(2001) },
    { meetingId: 0, text: 'note' },
    { meetingId: 2, text: null },
  ])
    expect(() => requireChatPin(raw)).toThrow()
  expect(requireChatPinRemove({ meetingId: 2, pinId: 5, text: 'x' })).toEqual({
    meetingId: 2,
    pinId: 5,
  })
  for (const raw of [{ meetingId: 2 }, { meetingId: 2, pinId: 0 }, { meetingId: null, pinId: 1 }])
    expect(() => requireChatPinRemove(raw)).toThrow()
})

it('accepts an attachment with empty text and validates its token', () => {
  const token = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'
  const kept = { meetingId: 3, text: '', attachmentToken: token }
  expect(requireChatSend({ meetingId: 3, text: '', attachmentToken: token })).toEqual(kept)
  expect(requireChatSend({ meetingId: 3, text: '  ', attachmentToken: token })).toEqual(kept)
  expect(requireChatSend({ meetingId: 3, text: '  look  ', attachmentToken: token })).toEqual({
    ...kept,
    text: 'look',
  })
  expect(() => requireChatSend({ meetingId: 3, text: 'hi', attachmentToken: 'nope' })).toThrow(
    'Invalid screen attachment reference.',
  )
  expect(() => requireChatSend({ meetingId: 3, text: '', attachmentToken: 'nope' })).toThrow(
    'Invalid screen attachment reference.',
  )
  expect(() =>
    requireChatSend({ meetingId: 3, text: 'x'.repeat(4001), attachmentToken: token }),
  ).toThrow()
  expect(() => requireChatSend({ meetingId: 3, text: '' })).toThrow()
})
