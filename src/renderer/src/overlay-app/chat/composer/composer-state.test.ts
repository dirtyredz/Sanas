import { expect, it } from 'vitest'
import type { ChatAdmission } from '@shared/live-controls/chat'
import {
  attachmentAfterSend,
  composerAction,
  pasteImage,
  composerReducer,
  submitComposer,
} from './composer-state'

it('clears the attached image only when it was sent or has expired in main', () => {
  expect(attachmentAfterSend({ accepted: true, turnId: 1 })).toBe('clear')
  expect(
    attachmentAfterSend({ accepted: false, reason: 'attachment-expired', message: 'gone' }),
  ).toBe('clear')
  expect(attachmentAfterSend({ accepted: false, reason: 'busy', message: 'busy' })).toBe('keep')
  expect(attachmentAfterSend({ accepted: false, reason: 'unavailable', message: 'no key' })).toBe(
    'keep',
  )
})

it('submits Enter, preserves Shift+Enter and IME, and leaves Escape to the shell', () => {
  expect(composerAction('Enter', false, false)).toBe('submit')
  expect(composerAction('Enter', true, false)).toBeNull()
  expect(composerAction('Enter', false, true)).toBeNull()
  expect(composerAction('Escape', false, false)).toBeNull()
})

it('retains the draft on rejection and failure, clearing only accepted admission', () => {
  const draft = { draft: 'Question', pending: true, error: '' }
  const rejected = composerReducer(draft, {
    type: 'result',
    result: { accepted: false, reason: 'busy', message: 'Busy' },
  })
  expect(rejected).toMatchObject({ draft: 'Question', pending: false, error: 'Busy' })
  expect(composerReducer(draft, { type: 'failure', message: 'offline' }).draft).toBe('Question')
  expect(
    composerReducer(draft, { type: 'result', result: { accepted: true, turnId: 1 } }),
  ).toMatchObject({
    draft: '',
    pending: false,
  })
  expect(composerReducer(rejected, { type: 'reset' })).toEqual({
    draft: '',
    pending: false,
    error: '',
  })
})

function deferred<T>(): {
  promise: Promise<T>
  resolve: (v: T) => void
  reject: (e: unknown) => void
} {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

it('reports a reply that lands after the meeting changed as stale', async () => {
  let current = 1
  const reply = deferred<ChatAdmission>()
  const outcome = submitComposer(
    { meetingId: 1, text: 'Why?', attachmentToken: 't' },
    {
      send: () => reply.promise,
      isCurrent: (id) => id === current,
    },
  )
  current = 2
  reply.resolve({ accepted: true, turnId: 1 })
  expect(await outcome).toEqual({ type: 'stale' })

  const failing = deferred<never>()
  const failed = submitComposer(
    { meetingId: 2, text: 'Why?' },
    { send: () => failing.promise, isCurrent: (id) => id === 3 },
  )
  failing.reject(new Error('offline'))
  expect(await failed).toEqual({ type: 'stale' })
})

it.each(['busy', 'unavailable', 'attachment-expired', 'accepted'] as const)(
  'routes an image through chat on %s',
  async (reason) => {
    const sent: unknown[] = []
    const text = reason === 'accepted' ? '' : 'Why?'
    const outcome = await submitComposer(
      { meetingId: 1, text, attachmentToken: 't' },
      {
        send: async (input) => {
          sent.push(input)
          return reason === 'accepted'
            ? { accepted: true, turnId: 1 }
            : { accepted: false, reason, message: 'Retry' }
        },
        isCurrent: () => true,
      },
    )
    expect(sent).toEqual([{ meetingId: 1, text, attachmentToken: 't' }])
    expect(outcome).toMatchObject({
      type: 'result',
      clearAttachment: reason === 'accepted' || reason === 'attachment-expired',
    })
    if (outcome.type !== 'result') throw Error('missing admission')
    const state = composerReducer({ draft: text, pending: true, error: '' }, outcome)
    expect(state.draft).toBe(text)
    if (reason === 'attachment-expired')
      expect(state.error).toBe('Attachment expired — attach it again')
  },
)

it.each(['busy', 'unavailable', 'offline', 'accepted'] as const)(
  'routes text through chat and handles %s',
  async (reason) => {
    const sent: unknown[] = []
    const outcome = await submitComposer(
      { meetingId: 7, text: 'Ask' },
      {
        isCurrent: () => true,
        send: async (input) => {
          sent.push(input)
          if (reason === 'offline') throw Error('private')
          return reason === 'accepted'
            ? { accepted: true, turnId: 2 }
            : { accepted: false, reason, message: 'Try again' }
        },
      },
    )
    expect(sent).toEqual([{ meetingId: 7, text: 'Ask' }])
    if (outcome.type === 'stale') throw Error('unexpected stale result')
    const state = composerReducer({ draft: 'Ask', pending: true, error: '' }, outcome)
    expect(state.draft).toBe(reason === 'accepted' ? '' : 'Ask')
    expect(state.error).toBe(
      reason === 'accepted'
        ? ''
        : reason === 'offline'
          ? 'Send failed. Check the meeting and try again.'
          : 'Try again',
    )
  },
)

it.each([
  ['text/plain', false],
  ['image/png', true],
  ['image/jpeg', true],
] as const)('handles %s paste', (type, image) => {
  const calls: string[] = []
  pasteImage(
    {
      clipboardData: { items: [{ type: 'text/plain' }, { type }] },
      preventDefault: () => calls.push('prevent'),
    },
    () => calls.push('clipboard'),
  )
  expect(calls).toEqual(image ? ['prevent', 'clipboard'] : [])
})
