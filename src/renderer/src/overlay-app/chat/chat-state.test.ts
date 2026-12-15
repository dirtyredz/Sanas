import { expect, it, vi } from 'vitest'
import type { ChatEvent, ChatSnapshot } from '@shared/live-controls/chat'
import { applyChatEvent, subscribeChat } from './chat-state'

const base: ChatSnapshot = {
  meetingId: 7,
  seq: 2,
  steering: { revision: 3, instruction: null, pins: [] },
  turns: [
    { id: 1, sentAt: 0, ownerText: 'Why?', reply: 'A', status: 'streaming', steeringRevision: 1 },
  ],
}
const delta = (seq: number, text: string): ChatEvent => ({
  kind: 'reply-delta',
  meetingId: 7,
  turnId: 1,
  seq,
  text,
})

it('subscribes before get, orders pending deltas and ignores duplicates and stale replies', async () => {
  let emit!: (event: ChatEvent) => void
  const update = vi.fn()
  const stop = vi.fn()
  const dispose = subscribeChat(
    {
      onEvent: (cb) => {
        emit = cb
        return stop
      },
      get: async () => {
        emit(delta(4, 'C'))
        emit(delta(3, 'B'))
        emit(delta(2, 'A'))
        return base
      },
    },
    7,
    update,
  )
  await Promise.resolve()
  emit(delta(4, 'C'))
  expect(update.mock.lastCall?.[0].turns[0].reply).toBe('ABC')
  dispose()
  expect(stop).toHaveBeenCalledOnce()
})

it('drops state and invalidates outstanding reads on reset, foreign events and disposal', async () => {
  let emit!: (event: ChatEvent) => void
  const reads: ((value: ChatSnapshot) => void)[] = []
  const update = vi.fn()
  const dispose = subscribeChat(
    {
      onEvent: (cb) => {
        emit = cb
        return () => {}
      },
      get: () => new Promise((resolve) => reads.push(resolve)),
    },
    7,
    update,
  )
  emit({ kind: 'reset', meetingId: 7, seq: 3 })
  emit({ ...delta(4, 'foreign'), meetingId: 8 })
  expect(reads).toHaveLength(3)
  reads[2]({ ...base, seq: 5, turns: [] })
  reads[0](base)
  await Promise.resolve()
  expect(update.mock.lastCall?.[0].turns).toEqual([])
  dispose()
  reads[1](base)
  await Promise.resolve()
  expect(update).toHaveBeenCalledTimes(4)
})

it('replaces a streaming turn and rejects late deltas and old steering revisions', () => {
  const settled = applyChatEvent(base, {
    kind: 'turn',
    meetingId: 7,
    seq: 3,
    turn: { ...base.turns[0], status: 'partial', notice: 'Interrupted' },
  })
  expect(applyChatEvent(settled, delta(4, 'wrong')).turns).toEqual(settled.turns)
  expect(
    applyChatEvent(base, {
      kind: 'steering',
      meetingId: 7,
      seq: 4,
      steering: { ...base.steering, revision: 2 },
    }).steering,
  ).toBe(base.steering)
})
