import {
  ATTACHMENT_DEFAULT_REQUEST,
  CHAT_MESSAGE_MAX_CHARS,
  CHAT_PINS_MAX_CHARS,
  CHAT_THREAD_MAX_TURNS,
  STEERING_INSTRUCTION_MAX_CHARS,
  STEERING_TTL_MS,
  type ChatEvent,
  type ChatTurn,
  type SteeringView,
} from '@shared/live-controls/chat'
import type { SuggestionEvent } from '@shared/types'
import type { MockDrafts } from './mock-screen-capture'

type SanasApi = Window['sanas']
type Body<E> = E extends ChatEvent ? Omit<E, 'meetingId' | 'seq'> : never
type EventBody = Body<ChatEvent>

// Browser-preview Agent Chat: a deterministic fake of main's meeting chat. Send opens a
// streaming turn and a requested card, sets steering for STEERING_TTL_MS, streams three reply
// chunks, then finishes both. Like main, seq and the steering revision never reset.

const REPLY = ['I’ll lead ', 'with a pilot ', 'and ask for a date.']
const CARD =
  '**Let’s start with ten seats on Monday. Can we review the results together on Friday?**\nI’ll send a one-page pilot plan this afternoon.'
const STEP_MS = 150

export function mockChat(
  getMeetingId: () => number | null,
  emit: (ev: SuggestionEvent) => void,
  drafts?: MockDrafts,
) {
  const listeners = new Set<(event: ChatEvent) => void>()
  let meetingId: number | null = null
  let seq = 0,
    revision = 0,
    turnSeq = 0,
    pinSeq = 0,
    cardSeq = 20000
  let turns: ChatTurn[] = []
  let steering: SteeringView = { revision, instruction: null, pins: [] }
  let expiry: ReturnType<typeof setTimeout> | null = null
  let streaming: ReturnType<typeof setTimeout>[] = []

  const publish = (body: EventBody): void => {
    if (meetingId === null) return
    const event = { ...body, meetingId, seq: ++seq } as ChatEvent
    listeners.forEach((cb) => cb(event))
  }
  const live = (id: number): void => {
    if (id !== getMeetingId()) throw new Error('This meeting is not live.')
    if (meetingId !== id) begin(id)
  }
  const begin = (id: number): void => {
    end()
    meetingId = id
  }
  const end = (): void => {
    streaming.forEach(clearTimeout)
    streaming = []
    if (expiry) clearTimeout(expiry)
    expiry = null
    turns = []
    steering = { revision: ++revision, instruction: null, pins: [] }
    if (meetingId !== null) publish({ kind: 'reset' })
    meetingId = null
  }
  const steer = (next: Omit<SteeringView, 'revision'>): SteeringView => {
    steering = { ...next, revision: ++revision }
    publish({ kind: 'steering', steering })
    return steering
  }
  const putTurn = (turn: ChatTurn): void => {
    turns = [...turns.filter((t) => t.id !== turn.id), turn].slice(-CHAT_THREAD_MAX_TURNS)
    publish({ kind: 'turn', turn })
  }
  const setInstruction = (text: string): void => {
    if (expiry) clearTimeout(expiry)
    const shortened = text.length > STEERING_INSTRUCTION_MAX_CHARS
    steer({
      ...steering,
      instruction: {
        text: shortened ? text.slice(0, STEERING_INSTRUCTION_MAX_CHARS).trimEnd() : text,
        shortened,
        expiresAt: Date.now() + STEERING_TTL_MS,
      },
    })
    expiry = setTimeout(() => {
      expiry = null
      steer({ ...steering, instruction: null })
    }, STEERING_TTL_MS)
  }

  const chat: SanasApi['chat'] = {
    get: async (id) => {
      live(id)
      return { meetingId: id, seq, turns, steering }
    },
    send: async ({ meetingId: id, text, attachmentToken }) => {
      const typed = text.trim()
      if (!typed && !attachmentToken) throw new Error('Type a message first.')
      if (typed.length > CHAT_MESSAGE_MAX_CHARS)
        throw new Error(`Text must be at most ${CHAT_MESSAGE_MAX_CHARS} characters.`)
      const attachment = attachmentToken ? drafts?.get(id, attachmentToken) : undefined
      if (attachmentToken && !attachment)
        return {
          accepted: false,
          reason: 'attachment-expired',
          message: 'The attachment is no longer available — attach it again or remove it.',
        }
      if (id !== getMeetingId())
        return {
          accepted: false,
          reason: 'unavailable',
          message: 'This meeting is no longer active.',
        }
      live(id)
      if (turns.some((t) => t.status === 'streaming'))
        return { accepted: false, reason: 'busy', message: 'Wait for the current reply first.' }
      if (attachmentToken) drafts?.discard(id, attachmentToken)
      const message = typed || ATTACHMENT_DEFAULT_REQUEST
      const suggestionId = ++cardSeq
      let turn: ChatTurn = {
        id: ++turnSeq,
        ...(attachment ? { attachment } : {}),
        ownerText: message,
        reply: '',
        status: 'streaming',
        suggestionId,
        // like main, an attachment sent alone does not steer later suggestions
        steeringRevision: typed ? revision + 1 : revision,
        sentAt: Date.now(),
      }
      if (typed) setInstruction(message)
      putTurn(turn)
      // a chat card carries no request text (docs/DECISIONS.md)
      const card = {
        suggestionId,
        meetingId: id,
        chatTurnId: turn.id,
        steeringRevision: turn.steeringRevision,
        trigger: 'hotkey' as const,
        purpose: 'answer' as const,
        manualKind: 'typed' as const,
        groundingContextId: 1,
      }
      emit({ ...card, kind: 'start', text: '' })
      emit({ ...card, kind: 'delta', text: CARD })
      REPLY.forEach((chunk, i) =>
        streaming.push(
          setTimeout(
            () => {
              turn = { ...turn, reply: turn.reply + chunk }
              turns = turns.map((t) => (t.id === turn.id ? turn : t))
              publish({ kind: 'reply-delta', turnId: turn.id, text: chunk })
              if (i < REPLY.length - 1) return
              emit({ ...card, kind: 'done', storedSuggestionId: suggestionId, text: CARD })
              putTurn({ ...turn, status: 'done' })
              streaming = []
            },
            STEP_MS * (i + 1),
          ),
        ),
      )
      return { accepted: true, turnId: turn.id }
    },
    clearSteering: async (id) => {
      live(id)
      if (expiry) clearTimeout(expiry)
      expiry = null
      return steer({ ...steering, instruction: null })
    },
    addPin: async ({ meetingId: id, text }) => {
      live(id)
      const note = text.trim()
      if (!note) throw new Error('A pinned note needs some text.')
      const used = steering.pins.reduce((n, p) => n + p.text.length, 0)
      if (used + note.length > CHAT_PINS_MAX_CHARS)
        throw new Error(
          `Pinned notes are limited to ${CHAT_PINS_MAX_CHARS} characters together; remove one first.`,
        )
      return steer({ ...steering, pins: [...steering.pins, { id: ++pinSeq, text: note }] })
    },
    removePin: async ({ meetingId: id, pinId }) => {
      live(id)
      if (!steering.pins.some((p) => p.id === pinId)) return steering
      return steer({ ...steering, pins: steering.pins.filter((p) => p.id !== pinId) })
    },
    onEvent: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
  }
  /** Ends the current meeting's chat (Stop or a scenario reset): listeners get `reset`. */
  return { chat, reset: end }
}
