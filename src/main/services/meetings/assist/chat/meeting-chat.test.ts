import { expect, it, vi } from 'vitest'
import { CHAT_THREAD_MAX_TURNS, type ChatEvent } from '@shared/live-controls/chat'
import { MeetingChat } from './meeting-chat'

const clock = { now: () => 0, setTimer: () => 0, clearTimer: () => {} }

function chatFor(meetingId: number): { chat: MeetingChat; events: ChatEvent[] } {
  const chat = new MeetingChat(clock, () => {})
  const events: ChatEvent[] = []
  chat.subscribe((event) => events.push(event))
  chat.begin(meetingId)
  return { chat, events }
}

function send(chat: MeetingChat, text: string, reply = 'ok'): number {
  const turn = chat.propose(text, 0)
  chat.commit(turn)
  chat.update(chat.activeMeeting()!, { ...turn, reply, status: 'done' })
  return turn.id
}

it('keeps the newest 24 turns with ordered events, and a proposed turn is not in the thread', () => {
  const { chat, events } = chatFor(5)
  const proposed = chat.propose('not admitted', 0)
  expect(chat.snapshot(5).turns).toEqual([])
  expect(chat.propose('again', 0).id).toBe(proposed.id) // an unadmitted proposal uses no id
  for (let i = 1; i <= CHAT_THREAD_MAX_TURNS + 2; i++) send(chat, `m${i}`)
  const snap = chat.snapshot(5)
  expect(snap.turns).toHaveLength(CHAT_THREAD_MAX_TURNS)
  expect(snap.turns[0].ownerText).toBe('m3')
  expect(snap.seq).toBe(events.length)
  expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1))
  expect(events.every((e) => e.meetingId === 5)).toBe(true)
})

it('a committed message becomes the instruction under the revision it predicted', () => {
  const steeringChanged = vi.fn()
  const chat = new MeetingChat(clock, steeringChanged)
  chat.begin(1)
  const turn = chat.propose('focus on budget', 0)
  chat.commit(turn)
  expect(chat.snapshot(1).steering).toMatchObject({
    revision: turn.steeringRevision,
    instruction: { text: 'focus on budget' },
  })
  expect(steeringChanged).toHaveBeenCalledOnce()
})

it('Clear stops earlier exchanges feeding prompts but keeps them on display', () => {
  const { chat } = chatFor(1)
  send(chat, 'first', 'reply one')
  send(chat, 'second', 'reply two')
  expect(chat.promptExchanges()).toEqual([
    { ownerText: 'first', reply: 'reply one' },
    { ownerText: 'second', reply: 'reply two' },
  ])
  chat.clearSteering(1)
  expect(chat.promptExchanges()).toEqual([])
  expect(chat.snapshot(1).turns).toHaveLength(2)
  send(chat, 'third', 'reply three')
  expect(chat.promptExchanges()).toEqual([{ ownerText: 'third', reply: 'reply three' }])
})

it('end resets the meeting: a reset event, then nothing answers for it', () => {
  const { chat, events } = chatFor(1)
  send(chat, 'hello')
  chat.addPin(1, 'pinned')
  chat.end()
  expect(events.at(-1)).toMatchObject({ kind: 'reset', meetingId: 1 })
  expect(() => chat.snapshot(1)).toThrow(/no longer active/)
  expect(() => chat.addPin(1, 'x')).toThrow(/no longer active/)
  chat.begin(2)
  expect(chat.snapshot(2)).toMatchObject({ turns: [], steering: { instruction: null, pins: [] } })
  expect(() => chat.snapshot(1)).toThrow()
})

it('a new meeting without a Stop still resets the old one', () => {
  const { chat, events } = chatFor(1)
  send(chat, 'hello')
  chat.begin(2)
  expect(events.at(-1)).toMatchObject({ kind: 'reset', meetingId: 1 })
  expect(chat.snapshot(2).turns).toEqual([])
})

it('stores the owner message at admission and the reply only once settled, never a partial', () => {
  const store = { ownerMessage: vi.fn(), agentMessage: vi.fn() }
  const chat = new MeetingChat(clock, () => {}, store)
  chat.begin(7)
  const turn = chat.propose('note this', 5)
  chat.commit(turn)
  expect(store.ownerMessage).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ ownerText: 'note this' }),
  )
  chat.appendReply(turn.id, 'part')
  chat.update(7, { ...turn, reply: 'part', status: 'streaming' })
  expect(store.agentMessage).not.toHaveBeenCalled()
  chat.update(7, { ...turn, reply: 'part and rest', status: 'done' })
  chat.update(7, { ...turn, reply: 'part and rest', status: 'done' })
  expect(store.agentMessage).toHaveBeenCalledOnce()
  expect(store.agentMessage).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ reply: 'part and rest' }),
  )
})

it('Stop keeps a reply that was still streaming as partial; an unadmitted proposal stores nothing', () => {
  const store = { ownerMessage: vi.fn(), agentMessage: vi.fn() }
  const chat = new MeetingChat(clock, () => {}, store)
  chat.begin(7)
  chat.propose('never admitted', 0)
  const turn = chat.propose('streams', 0)
  chat.commit(turn)
  chat.appendReply(turn.id, 'half')
  chat.end()
  expect(store.ownerMessage).toHaveBeenCalledOnce()
  expect(store.agentMessage).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ reply: 'half', status: 'partial' }),
  )
})
