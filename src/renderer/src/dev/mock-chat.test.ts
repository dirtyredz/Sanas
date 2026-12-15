import { afterEach, expect, it, vi } from 'vitest'
import type { ChatEvent } from '@shared/live-controls/chat'
import type { SuggestionEvent } from '@shared/types'
import { ATTACHMENT_DEFAULT_REQUEST } from '@shared/live-controls/chat'
import { mockChat } from './mock-chat'
import { MockDrafts } from './mock-screen-capture'

afterEach(() => vi.useRealTimers())

function setup() {
  vi.useFakeTimers()
  const cards: SuggestionEvent[] = []
  const events: ChatEvent[] = []
  const drafts = new MockDrafts()
  const mock = mockChat(
    () => 7,
    (ev) => cards.push(ev),
    drafts,
  )
  mock.chat.onEvent((ev) => events.push(ev))
  return { ...mock, cards, events, drafts }
}

it('streams a deterministic reply, refreshes a card and steers for 120 s', async () => {
  const { chat, cards, events } = setup()
  await expect(chat.send({ meetingId: 7, text: '  keep it short ' })).resolves.toEqual({
    accepted: true,
    turnId: 1,
  })
  expect((await chat.send({ meetingId: 7, text: 'again' })).accepted).toBe(false)
  await vi.advanceTimersByTimeAsync(450)
  const snap = await chat.get(7)
  expect(snap.turns).toMatchObject([
    { id: 1, ownerText: 'keep it short', status: 'done', reply: expect.stringContaining('pilot') },
  ])
  expect(snap.steering.instruction?.text).toBe('keep it short')
  expect(snap.turns[0].steeringRevision).toBe(snap.steering.revision)
  expect(cards.map((c) => c.kind)).toEqual(['start', 'delta', 'done'])
  expect(cards[0]).not.toHaveProperty('requestText')
  expect(events.map((e) => e.kind)).toEqual([
    'steering',
    'turn',
    'reply-delta',
    'reply-delta',
    'reply-delta',
    'turn',
  ])
  expect(events.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6])
  await vi.advanceTimersByTimeAsync(120_000)
  expect((await chat.get(7)).steering.instruction).toBeNull()
})

it('clears steering, bounds pins and resets with a monotonic revision', async () => {
  const { chat, reset, events } = setup()
  await chat.send({ meetingId: 7, text: 'focus on budget' })
  const cleared = await chat.clearSteering(7)
  expect(cleared.instruction).toBeNull()
  const pinned = await chat.addPin({ meetingId: 7, text: 'Use metric units' })
  expect(pinned.pins).toEqual([{ id: 1, text: 'Use metric units' }])
  await expect(chat.addPin({ meetingId: 7, text: 'x'.repeat(2000) })).rejects.toThrow()
  expect((await chat.removePin({ meetingId: 7, pinId: 1 })).pins).toEqual([])
  const before = (await chat.get(7)).steering.revision
  reset()
  expect(events.at(-1)?.kind).toBe('reset')
  const after = await chat.get(7)
  expect(after.turns).toEqual([])
  expect(after.steering.revision).toBeGreaterThan(before)
  await expect(chat.get(8)).rejects.toThrow()
})

it('a synchronous refetch from reset never restores the ended thread', async () => {
  const { chat, reset } = setup()
  await chat.send({ meetingId: 7, text: 'private' })
  let read: ReturnType<typeof chat.get> | undefined
  chat.onEvent((event) => {
    if (event.kind === 'reset') read = chat.get(7)
  })
  reset()
  expect((await read)?.turns.length).toBe(0)
})

it('an attachment sent alone is accepted, consumed and does not steer', async () => {
  const { chat, drafts } = setup()
  const token = drafts.put(7, 'file', 'architecture.png')
  const revision = (await chat.get(7)).steering.revision
  await expect(chat.send({ meetingId: 7, text: '', attachmentToken: token })).resolves.toEqual({
    accepted: true,
    turnId: 1,
  })
  const snap = await chat.get(7)
  expect(snap.turns[0]).toMatchObject({
    ownerText: ATTACHMENT_DEFAULT_REQUEST,
    attachment: { source: 'file', label: 'architecture.png' },
  })
  expect(drafts.get(7, token)).toBeUndefined()
  expect(snap.steering.instruction).toBeNull()
  expect(snap.steering.revision).toBe(revision)
})

it('an attachment sent with text steers with that text', async () => {
  const { chat, drafts } = setup()
  const token = drafts.put(7, 'screen', 'Preview')
  await chat.send({ meetingId: 7, text: ' explain this ', attachmentToken: token })
  const snap = await chat.get(7)
  expect(snap.steering.instruction?.text).toBe('explain this')
  expect(snap.turns[0].attachment).toEqual({ source: 'screen', label: 'Preview' })
})

it('an expired token is rejected without a turn or event and keeps the other draft', async () => {
  const { chat, drafts, events } = setup()
  const stale = drafts.put(7, 'screen', 'Old')
  const current = drafts.put(7, 'window', 'New')
  const reply = await chat.send({ meetingId: 7, text: 'hi', attachmentToken: stale })
  expect(reply).toMatchObject({ accepted: false, reason: 'attachment-expired' })
  expect((await chat.get(7)).turns).toEqual([])
  expect(events).toEqual([])
  expect(drafts.get(7, current)).toBeDefined()
  expect(await chat.send({ meetingId: 7, text: 'hi', attachmentToken: 'unknown' })).toMatchObject({
    accepted: false,
    reason: 'attachment-expired',
  })
  expect(drafts.get(7, current)).toBeDefined()
})
