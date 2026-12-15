import type { Admission, ManualRequest } from '@shared/live-controls/types'
import type {
  CaptureAttachResult,
  CaptureDraftView,
  CaptureStatus,
} from '@shared/live-controls/capture'
import { CaptureStatusBroadcaster } from './capture-status'
import type { AcquiredCapture } from '../../../screen-capture'
import type { CaptureDraft, CaptureDrafts } from './capture-drafts'
import type { DraftRefusal } from './capture-ports'
import type { AssistInput } from './manual-requests'

// Coordinates screen captures for the running meeting: Capture screen (capture → one
// requested answer) and the composer's Attach screen (capture → main-owned draft → sent with a
// typed question). Acquisition is slow and asynchronous, so it runs OUTSIDE the lifecycle
// queue (Pause and Stop never wait for it) and the result re-enters the queue to be admitted
// against the same meeting — a meeting that ended meanwhile simply discards it.
//
// Admission is deliberately simple (owner scope cut, docs/plans/screen-capture.md §8): a
// capture is refused as busy before acquisition when a requested answer is already running or
// another capture is still being prepared. A requested answer that starts while a capture is
// being prepared wins, and the capture then reports busy.

export interface CaptureRequestDeps<Target> {
  serialize<T>(fn: () => Promise<T>): Promise<T>
  liveMeetingId(): number | null
  canRequest(): boolean
  apiKeySet(): boolean
  /** Picks the display synchronously, before the overlay is revealed. */
  target(): Target
  /** Captures and encodes the target display (bounded deadline). */
  acquire(target: Target): Promise<AcquiredCapture>
  request(input: AssistInput): Admission
  status(status: CaptureStatus): void
  drafts: CaptureDrafts
}

const BUSY = 'A requested answer is already running.'
const PREPARING = 'An attachment is already being prepared.'
const ENDED = 'This meeting is no longer active.'
const NO_MEETING = 'Start a meeting to capture the screen.'
const NO_KEY = 'No Anthropic API key set — add it in Settings.'
const EXPIRED = 'The attachment is no longer available — attach it again or remove it.'

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export class CaptureRequests<Target> {
  private preparing = false
  private readonly feedback: CaptureStatusBroadcaster

  constructor(private readonly deps: CaptureRequestDeps<Target>) {
    this.feedback = new CaptureStatusBroadcaster((status) => deps.status(status))
  }

  /** The latest status, for an overlay that mounts after it was broadcast. */
  status(): CaptureStatus {
    return this.feedback.get()
  }

  private refuse(
    meetingId: number | null,
    reason: 'busy' | 'unavailable',
    text: string,
  ): Admission {
    this.feedback.set(meetingId, 'failed', text)
    return { accepted: false, reason, message: text }
  }

  /** Capture screen (button or shortcut). `meetingId` null means "the live meeting". */
  async capture(requested: number | null = null): Promise<Admission> {
    const meetingId = requested ?? this.deps.liveMeetingId()
    if (meetingId === null || meetingId !== this.deps.liveMeetingId())
      return this.refuse(meetingId, 'unavailable', requested === null ? NO_MEETING : ENDED)
    if (this.preparing) return this.refuse(meetingId, 'busy', PREPARING)
    if (!this.deps.canRequest()) return this.refuse(meetingId, 'busy', BUSY)
    if (!this.deps.apiKeySet()) return this.refuse(meetingId, 'unavailable', NO_KEY)
    this.preparing = true
    try {
      const target = this.deps.target()
      this.feedback.set(meetingId, 'capturing', 'Capturing…')
      const captured = await this.deps.acquire(target)
      const result = await this.deps.serialize(async (): Promise<Admission> => {
        if (this.deps.liveMeetingId() !== meetingId)
          return { accepted: false, reason: 'unavailable', message: ENDED }
        return this.deps.request({ meetingId, kind: 'capture', image: captured.image })
      })
      if (result.accepted)
        this.feedback.set(meetingId, 'analyzing', `Screen captured: ${captured.label} — analyzing…`)
      else if (this.deps.liveMeetingId() !== meetingId)
        this.feedback.set(null, 'idle') // Stopped
      else this.feedback.set(meetingId, 'failed', result.message)
      return result
    } catch (e) {
      return this.refuse(meetingId, 'unavailable', message(e))
    } finally {
      this.preparing = false
    }
  }

  /** Attach an image to the meeting's composer draft, replacing any previous one: by default
   *  the screen under the overlay, otherwise whatever `acquire` yields (another display, a
   *  window, a file, the clipboard). A failed or cancelled replacement leaves the previous
   *  draft in place. */
  async attach(
    meetingId: number,
    acquire: () => Promise<AcquiredCapture | null> = () => this.deps.acquire(this.deps.target()),
  ): Promise<CaptureAttachResult> {
    if (meetingId !== this.deps.liveMeetingId()) return { ok: false, message: ENDED }
    if (this.preparing) return { ok: false, message: PREPARING }
    this.preparing = true
    try {
      const captured = await acquire()
      if (!captured) return { ok: false, message: '', cancelled: true }
      return await this.deps.serialize(async (): Promise<CaptureAttachResult> => {
        if (this.deps.liveMeetingId() !== meetingId) return { ok: false, message: ENDED }
        const draft: CaptureDraftView = this.deps.drafts.put(meetingId, captured.image, {
          source: captured.source,
          label: captured.label,
          thumbnail: captured.thumbnail,
          width: captured.width,
          height: captured.height,
        })
        return { ok: true, draft }
      })
    } catch (e) {
      return { ok: false, message: message(e) }
    } finally {
      this.preparing = false
    }
  }

  discard(meetingId: number, token: string): void {
    this.deps.drafts.discard(meetingId, token)
  }

  /** A typed question naming a composer draft. Called inside the lifecycle queue. */
  sendWithDraft(input: Extract<ManualRequest, { kind: 'typed' }>, token: string): Admission {
    return this.withDraft(input.meetingId, token, (draft) =>
      this.deps.request({
        meetingId: input.meetingId,
        kind: 'capture',
        text: input.text,
        image: draft.image,
      }),
    )
  }

  /** Sends the meeting's draft through `send` (one provider call carries its image). Called
   *  inside the lifecycle queue. The draft is consumed only when `send` is accepted; a refusal
   *  keeps it, and a stale token is refused outright: never sent as text alone. */
  withDraft<R extends { accepted: boolean }>(
    meetingId: number,
    token: string,
    send: (draft: CaptureDraft) => R,
  ): R | DraftRefusal {
    const draft = this.deps.drafts.get(meetingId, token)
    if (!draft) return { accepted: false, reason: 'attachment-expired', message: EXPIRED }
    if (this.preparing) return { accepted: false, reason: 'busy', message: PREPARING }
    const result = send(draft)
    if (result.accepted) this.deps.drafts.discard(meetingId, token)
    return result
  }

  /** The meeting ended or a new one began: drafts and stale feedback go. A capture still
   *  being prepared is discarded when it re-enters the queue. */
  meetingChanged(): void {
    this.deps.drafts.clear()
    this.feedback.clear()
  }

  /** The overlay renderer went away: nothing can send its drafts any more. */
  rendererGone(): void {
    this.deps.drafts.clear()
  }
}
