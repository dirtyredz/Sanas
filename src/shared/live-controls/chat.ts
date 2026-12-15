// Agent Chat in the overlay: the owner talks to the agent during a meeting, and each message
// refreshes the suggestion above it and steers later assistance for a while. Everything here
// is ephemeral meeting memory owned by main: no chat text, reply, pin or steering is ever
// persisted (docs/DECISIONS.md, 2026-12-14). The overlay is the only window that receives
// chat events or may issue chat commands.
//
// Reconciliation: subscribe to events first, then fetch the snapshot; apply only events whose
// `meetingId` matches the snapshot's and whose `seq` is greater than the snapshot's `seq`.
// An event for another meeting (or `reset`) means: fetch the snapshot again.

/** Longest owner message accepted by Send; used in full for that message's own request. */
export const CHAT_MESSAGE_MAX_CHARS = 4000
/** The active instruction as later requests see it (the chip shows exactly this text). */
export const STEERING_INSTRUCTION_MAX_CHARS = 600
/** An instruction steers later requests for this long after it was sent, unless replaced or cleared. */
export const STEERING_TTL_MS = 120_000
/** Combined length of all pinned notes in one meeting. */
export const CHAT_PINS_MAX_CHARS = 2000
/** Completed exchanges kept for display; older ones drop off. */
export const CHAT_THREAD_MAX_TURNS = 24

/** 'streaming': reply text is arriving. 'done': suggestion and reply both arrived.
 *  'partial': one of the two is missing or was cut off (see `notice`). 'failed': nothing usable. */
export type ChatTurnStatus = 'streaming' | 'done' | 'partial' | 'failed'

export interface ChatTurn {
  id: number
  /** The owner's message, as sent. */
  ownerText: string
  /** The agent's conversational reply so far; never fabricated when the model returned none. */
  reply: string
  status: ChatTurnStatus
  /** Why a turn is partial or failed, ready to show. */
  notice?: string
  /** The suggestion card this turn produced (its SuggestionEvent.suggestionId), once started. */
  suggestionId?: number
  /** The steering revision this message set. */
  steeringRevision: number
  /** Wall-clock milliseconds when main accepted the message. */
  sentAt: number
}

export interface ChatPin {
  id: number
  text: string
}

/** What currently steers suggestions. `revision` advances on every set, Clear, expiry and pin
 *  change; an older revision never comes back. */
export interface SteeringView {
  revision: number
  /** The active instruction, already bounded to STEERING_INSTRUCTION_MAX_CHARS; null when none. */
  instruction: {
    text: string
    /** True when the owner's message was longer than the bound and was shortened for steering. */
    shortened: boolean
    /** Wall-clock milliseconds when it stops steering. */
    expiresAt: number
  } | null
  pins: ChatPin[]
}

export interface ChatSnapshot {
  meetingId: number
  /** The sequence of the last event already reflected here. */
  seq: number
  /** Oldest first, at most CHAT_THREAD_MAX_TURNS. */
  turns: ChatTurn[]
  steering: SteeringView
}

export type ChatEvent = { meetingId: number; seq: number } & (
  | /** A turn was added or changed state (replace by id). */ { kind: 'turn'; turn: ChatTurn }
  | /** More reply text for a streaming turn (append). */ {
      kind: 'reply-delta'
      turnId: number
      text: string
    }
  | { kind: 'steering'; steering: SteeringView }
  | /** The meeting's chat ended (Stop or a new meeting): drop it and fetch again. */ {
      kind: 'reset'
    }
)

export interface ChatSendRequest {
  meetingId: number
  text: string
}
export interface ChatPinRequest {
  meetingId: number
  text: string
}
export interface ChatPinRemoveRequest {
  meetingId: number
  pinId: number
}

/** Rejected sends keep nothing: the composer keeps its text and the owner may retry. */
export type ChatAdmission =
  | { accepted: true; turnId: number }
  | { accepted: false; reason: 'busy' | 'unavailable'; message: string }
