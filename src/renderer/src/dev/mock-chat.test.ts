import { afterEach, expect, it, vi } from 'vitest'
import type { ChatEvent } from '@shared/live-controls/chat'
import type { SuggestionEvent } from '@shared/types'
import { mockChat } from './mock-chat'

afterEach(() => vi.useRealTimers())

function setup() {
  vi.useFakeTimers()
  const cards: SuggestionEvent[] = []
  const events: ChatEvent[] = []
  const mock = mockChat(
    () => 7,
    (ev) => cards.push(ev),
  )
  mock.chat.onEvent((ev) => events.push(ev))
  return { ...mock, cards, events }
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
