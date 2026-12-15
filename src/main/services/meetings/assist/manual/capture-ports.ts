import type { Admission, ManualRequest } from '@shared/live-controls/types'
import type { CaptureDraft } from './capture-drafts'
import type { AssistInput } from './manual-requests'

/** What the screen-capture feature needs from the running meeting session. */
export interface CaptureSessionPort {
  /** True while no requested answer holds the hotkey lane. */
  canRequest(): boolean
  request(input: AssistInput): Admission
}

/** A send naming a composer draft that cannot go ahead; assignable to Admission and to
 *  ChatAdmission. */
export type DraftRefusal = {
  accepted: false
  reason: 'attachment-expired' | 'busy'
  message: string
}

/** What live controls may call: send something together with the meeting's composer draft. */
export interface DraftSends {
  /** A typed question with its attached image. */
  sendWithDraft(input: Extract<ManualRequest, { kind: 'typed' }>, token: string): Admission
  /** Any send that carries the draft's image; the draft is consumed only when accepted. */
  withDraft<R extends { accepted: boolean }>(
    meetingId: number,
    token: string,
    send: (draft: CaptureDraft) => R,
  ): R | DraftRefusal
}
