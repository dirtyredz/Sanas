import {
  CHAT_THREAD_MAX_TURNS,
  type ChatEvent,
  type ChatSnapshot,
  type ChatTurn,
  type SteeringView,
} from '@shared/live-controls/chat'
import type { ChatExchange } from '../../../assistant/live-controls/chat-prompts'
import type { ChatStore } from './chat-store'
import { Steering, type SteeringClock } from './steering'

// The live meeting's Agent Chat: the bounded thread, its steering and the ordered event stream
// the overlay reconciles against (shared/live-controls/chat.ts). Memory only, one meeting at a
// time; Stop, a failed Start and a new meeting drop the thread and steering (DECISIONS
// 2026-12-14). Messages and settled replies also go to the optional `store`, as text, so they
// outlive the meeting's chat (DECISIONS 2026-12-15).

type EventBody<E> = E extends ChatEvent ? Omit<E, 'meetingId' | 'seq'> : never
type ChatEventBody = EventBody<ChatEvent>

export class MeetingChat {
  readonly steering: Steering
  private meetingId: number | null = null
  private turns: ChatTurn[] = []
  private nextTurnId = 1
  /** Turns before this id no longer feed chat prompts (the owner pressed Clear). */
  private promptFloor = 1
  private seq = 0
  private readonly listeners = new Set<(event: ChatEvent) => void>()

  private readonly settled = new Set<number>()

  /** `steeringChanged` runs on every steering revision change (LiveAssistance cancels coaching). */
  constructor(
    clock: SteeringClock,
    steeringChanged: () => void,
    private readonly store?: ChatStore,
  ) {
    this.steering = new Steering(clock, () => {
      this.emit({ kind: 'steering', steering: this.steering.view() })
      steeringChanged()
    })
  }

  /** Every event, in order, for whichever meeting is active. Returns the unsubscribe. */
  subscribe(listener: (event: ChatEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  activeMeeting(): number | null {
    return this.meetingId
  }

  /** A new meeting: an empty thread and no steering. */
  begin(meetingId: number): void {
    this.end()
    this.meetingId = meetingId
  }

  /** The meeting is over (Stop or a Start that failed): drop everything and say so. */
  end(): void {
    const ended = this.meetingId
    // a reply still streaming will never settle once the meeting is gone: keep what arrived
    if (ended !== null)
      for (const turn of this.turns)
        if (turn.status === 'streaming' && !this.settled.has(turn.id))
          this.store?.agentMessage(ended, { ...turn, status: 'partial' })
    this.steering.reset()
    this.turns = []
    this.settled.clear()
    this.promptFloor = this.nextTurnId
    if (ended === null) return
    this.emit({ kind: 'reset' })
    this.meetingId = null
  }

  /** Throws when `meetingId` is not the active meeting. */
  snapshot(meetingId: number): ChatSnapshot {
    this.requireActive(meetingId)
    return {
      meetingId,
      seq: this.seq,
      turns: this.turns.map((turn) => ({ ...turn })),
      steering: this.steering.view(),
    }
  }

  /** The turn a message would become, not yet in the thread: it joins only once its request is
   *  admitted (`commit`), carrying the steering revision that commit will set. `steers` false
   *  (an attachment sent with no text): the turn runs under the current steering and changes
   *  none of it. */
  propose(ownerText: string, sentAt: number, steers = true): ChatTurn {
    return {
      id: this.nextTurnId,
      ownerText,
      reply: '',
      status: 'streaming',
      steeringRevision: this.steering.revision + (steers ? 1 : 0),
      sentAt,
    }
  }

  /** An admitted message joins the thread and, when it `steers`, becomes the active
   *  instruction. */
  commit(turn: ChatTurn, steers = true): void {
    if (turn.id !== this.nextTurnId) throw new Error('Chat turn committed out of order.')
    this.nextTurnId++
    this.turns.push({ ...turn })
    if (this.turns.length > CHAT_THREAD_MAX_TURNS) this.turns.shift()
    this.emit({ kind: 'turn', turn: { ...turn } })
    this.store?.ownerMessage(this.meetingId!, turn)
    if (!steers) return
    const revision = this.steering.set(turn.ownerText)
    if (revision !== turn.steeringRevision)
      throw new Error('Chat steering revision moved while the message was admitted.')
  }

  /** A turn of `meetingId` changed state; ignored once that meeting's chat has closed (its
   *  streaming partial was stored at `end`) and once the turn has left the thread. */
  update(meetingId: number, turn: ChatTurn): void {
    if (meetingId !== this.meetingId) return
    if (turn.status !== 'streaming' && !this.settled.has(turn.id)) {
      this.settled.add(turn.id)
      this.store?.agentMessage(meetingId, turn)
    }
    const at = this.turns.findIndex((t) => t.id === turn.id)
    if (at < 0) return
    this.turns[at] = { ...turn }
    this.emit({ kind: 'turn', turn: { ...turn } })
  }

  /** More reply text for a streaming turn; ignored once it has left the thread. */
  appendReply(turnId: number, text: string): void {
    const turn = this.turns.find((t) => t.id === turnId)
    if (!turn || !text) return
    turn.reply += text
    this.emit({ kind: 'reply-delta', turnId, text })
  }

  /** Clear: the active instruction stops steering and earlier exchanges stop feeding chat
   *  prompts; the thread stays readable. Pins are kept (they have their own actions). */
  clearSteering(meetingId: number): SteeringView {
    this.requireActive(meetingId)
    this.promptFloor = this.nextTurnId
    this.steering.clear()
    return this.steering.view()
  }

  /** Throws when the note is empty or the pins would exceed their combined bound. */
  addPin(meetingId: number, text: string): SteeringView {
    this.requireActive(meetingId)
    this.steering.addPin(text)
    return this.steering.view()
  }

  removePin(meetingId: number, pinId: number): SteeringView {
    this.requireActive(meetingId)
    this.steering.removePin(pinId)
    return this.steering.view()
  }

  /** Finished exchanges since the last Clear, oldest first, for the next chat prompt. */
  promptExchanges(): ChatExchange[] {
    return this.turns
      .filter((t) => t.id >= this.promptFloor && t.status !== 'streaming' && t.reply)
      .map((t) => ({ ownerText: t.ownerText, reply: t.reply }))
  }

  private requireActive(meetingId: number): void {
    if (this.meetingId === null || this.meetingId !== meetingId)
      throw new Error('This meeting is no longer active.')
  }

  private emit(body: ChatEventBody): void {
    if (this.meetingId === null) return
    const event = { ...body, meetingId: this.meetingId, seq: ++this.seq } as ChatEvent
    for (const listener of this.listeners) listener(event)
  }
}
