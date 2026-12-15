/** One saved revision of a meeting's context text. Revision 0 is the text entered before
 *  Start (possibly empty); each Apply adds the next revision. */
export interface MeetingContext {
  meetingId: number
  revision: number
  text: string
}
export interface ContextUpdate {
  meetingId: number
  expectedRevision: number
  text: string
}
/** 'capture' is an answer that was sent a screenshot: a direct Capture screen, or a typed
 *  question with an attached screen or window. 'attachment' is a chat answer that was sent an
 *  image file or a pasted image. Both are stored as 'typed' (see main/db/repos/manual-kind.ts). */
export type ManualKind = 'typed' | 'detail' | 'audience' | 'capture' | 'attachment'
/** A typed request's `captureToken` names a main-owned composer draft (Attach screen); the
 *  renderer never sends image data. */
export type ManualRequest = { meetingId: number } & (
  | { kind: 'typed'; text: string; captureToken?: string }
  | { kind: 'detail'; sourceSuggestionId: number }
  | { kind: 'audience' }
)
export type Admission =
  | { accepted: true; storedSuggestionId?: number }
  | {
      accepted: false
      /** 'attachment-expired': the composer's capture token is stale; nothing was sent. */
      reason: 'busy' | 'unavailable' | 'no-evidence' | 'attachment-expired'
      message: string
    }
export interface SuggestionMetadata {
  contextRevision?: number | null
  groundingContextId?: number | null
  sourceSuggestionId?: number | null
  requestText?: string | null
  manualKind?: ManualKind | null
  storedSuggestionId?: number
}

/** Live-only tags on a suggestion card; never persisted, so a stored suggestion has none. */
export interface LiveSuggestionTags {
  /** The steering revision the request was built under (shared/live-controls/chat.ts). */
  steeringRevision?: number
  /** The Agent Chat turn that requested this card. */
  chatTurnId?: number
}

/** What one Answer now press did; only `started` and `reshown` show something. */
export type AnswerNowOutcome =
  'started' | 'reshown' | 'busy' | 'pending' | 'no-transcript' | 'reserved-elsewhere' | 'inactive'

/** Main-originated reselection, including a snapshot for history restoration. */
export interface AnswerSelection extends SuggestionMetadata, LiveSuggestionTags {
  suggestionId: number
  meetingId: number
  trigger: 'ambient' | 'hotkey'
  purpose: 'answer' | 'next-point'
  text: string
  streaming: boolean
}
