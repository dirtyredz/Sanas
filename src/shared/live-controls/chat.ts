// Agent Chat in the overlay: the owner talks to the agent during a meeting, and each message
// refreshes the suggestion above it and steers later assistance for a while. Everything here
// is meeting state owned by main. Messages and settled replies are kept as text with the
// meeting (docs/DECISIONS.md, 2026-12-15); pins, steering and image bytes never are. The overlay is the only window that receives
// chat events or may issue chat commands.
//
// Reconciliation: subscribe to events first, then fetch the snapshot; apply only events whose
// `meetingId` matches the snapshot's and whose `seq` is greater than the snapshot's `seq`.
// An event for another meeting (or `reset`) means: fetch the snapshot again.

import type { AttachmentSource } from './capture'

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
/** Persisted chat bounds (an owner message is already capped by CHAT_MESSAGE_MAX_CHARS). */
export const CHAT_STORED_REPLY_MAX_CHARS = 20_000
export const CHAT_STORED_ATTACHMENT_LABEL_MAX_CHARS = 200
/** Rows kept per meeting (owner and agent messages together); later ones are not stored. */
export const CHAT_STORED_MAX_MESSAGES = 400
/** The request sent when the owner sends an attachment with no text. */
export const ATTACHMENT_DEFAULT_REQUEST =
  'What in this image matters for the meeting right now, and what should I say about it?'

/** 'streaming': reply text is arriving. 'done': suggestion and reply both arrived.
 *  'partial': one of the two is missing or was cut off (see `notice`). 'failed': nothing usable. */
export type ChatTurnStatus = 'streaming' | 'done' | 'partial' | 'failed'

export interface ChatTurn {
  id: number
  /** The owner's message, as sent (ATTACHMENT_DEFAULT_REQUEST for an attachment sent alone). */
  ownerText: string
  /** The image sent with this message, as metadata only: the image itself went to the agent
   *  once, with this message, and is never kept or sent again. */
  attachment?: { source: AttachmentSource; label: string }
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
  /** May be empty only when `attachmentToken` is set (ATTACHMENT_DEFAULT_REQUEST is sent). */
  text: string
  /** The meeting's composer attachment (CaptureDraftView.token), sent with this message and
   *  consumed only when the message is accepted. A stale token refuses the whole send. */
  attachmentToken?: string
}
export interface ChatPinRequest {
  meetingId: number
  text: string
}
export interface ChatPinRemoveRequest {
  meetingId: number
  pinId: number
}

/** Rejected sends keep nothing: the composer keeps its text and attachment, and the owner may
 *  retry. 'attachment-expired': the attachment is gone (replaced, removed or the meeting
 *  changed); attach again or remove it. The text is never sent without it. */
export type ChatAdmission =
  | { accepted: true; turnId: number }
  | { accepted: false; reason: 'busy' | 'unavailable' | 'attachment-expired'; message: string }
