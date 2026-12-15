import { IPC } from '@shared/ipc'
import type { Admission } from '@shared/live-controls/types'
import type {
  CaptureAttachResult,
  CaptureStatus,
  DisplayChoice,
  WindowChoice,
} from '@shared/live-controls/capture'
import { loadSettings } from '../../../../config/settings'
import { broadcast } from '../../../../windows/broadcast'
import { overlayBounds, overlayDialogParent } from '../../../../windows/overlay-window'
import { createImageAttachments, createScreenCapture } from '../../../screen-capture'
import { CaptureDrafts } from './capture-drafts'
import { CaptureRequests } from './capture-requests'
import type { CaptureSessionPort, DraftSends } from './capture-ports'
import { assistReady } from '../suggestion/suggestion-requests'

interface CaptureFeatureDeps {
  serialize<T>(fn: () => Promise<T>): Promise<T>
  liveMeetingId(): number | null
  live: CaptureSessionPort
}

const ENDED = 'This meeting is no longer active.'

/** Screen capture and image attachments for the running meeting: the display and window
 *  capture, the image picker and clipboard, the composer draft store and the request
 *  coordinator, so the orchestrator knows none of them. `drafts` is what `createLiveControls`
 *  needs to send a typed question or a chat message with its attachment. */
export function createCaptureFeature(deps: CaptureFeatureDeps): {
  drafts: DraftSends
  /** Capture screen (overlay button or shortcut). The display is chosen synchronously inside
   *  this call, so the shortcut calls it BEFORE revealing the overlay. */
  captureScreen(meetingId?: number | null): Promise<Admission>
  /** Grab a screen into the draft: the one under the overlay, or display `displayId`. */
  attachScreen(meetingId: number, displayId?: number): Promise<CaptureAttachResult>
  listDisplays(meetingId: number): DisplayChoice[]
  listWindows(meetingId: number): Promise<WindowChoice[]>
  attachWindow(meetingId: number, token: string): Promise<CaptureAttachResult>
  attachFile(meetingId: number): Promise<CaptureAttachResult>
  attachClipboard(meetingId: number): Promise<CaptureAttachResult>
  discardScreen(meetingId: number, token: string): void
  captureStatus(): CaptureStatus
  screenRendererGone(): void
  /** The meeting began or ended: drafts, listed windows and stale feedback belong to one
   *  meeting. */
  meetingChanged(): void
} {
  const screen = createScreenCapture(overlayBounds)
  const images = createImageAttachments(overlayDialogParent)
  const requests = new CaptureRequests({
    serialize: deps.serialize,
    liveMeetingId: deps.liveMeetingId,
    canRequest: () => deps.live.canRequest(),
    apiKeySet: () => assistReady(loadSettings()),
    target: screen.target,
    acquire: screen.acquire,
    request: (input) => deps.live.request(input),
    status: (status) => broadcast(IPC.ScreenCaptureStatus, status),
    drafts: new CaptureDrafts(),
  })
  const live = (meetingId: number): void => {
    if (meetingId !== deps.liveMeetingId()) throw new Error(ENDED)
  }
  return {
    drafts: requests,
    captureScreen: (meetingId = null) => requests.capture(meetingId),
    attachScreen: (meetingId, displayId) =>
      requests.attach(
        meetingId,
        displayId === undefined ? undefined : async () => screen.acquire(screen.display(displayId)),
      ),
    listDisplays: (meetingId) => {
      live(meetingId)
      return screen.displays()
    },
    listWindows: async (meetingId) => {
      live(meetingId)
      return screen.windows()
    },
    attachWindow: (meetingId, token) =>
      requests.attach(meetingId, () => screen.acquireWindow(token)),
    attachFile: (meetingId) => requests.attach(meetingId, () => images.pickFile()),
    attachClipboard: (meetingId) => requests.attach(meetingId, async () => images.paste()),
    discardScreen: (meetingId, token) => requests.discard(meetingId, token),
    captureStatus: () => requests.status(),
    screenRendererGone: () => requests.rendererGone(),
    meetingChanged: () => {
      requests.meetingChanged()
      screen.clearWindows()
    },
  }
}
