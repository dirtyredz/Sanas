// Screen-capture and image-attachment contracts shared by main, preload and the overlay. Image
// bytes never cross this boundary: the renderer only ever sees a bounded thumbnail of a
// main-owned draft and refers back to it through a main-issued token. The renderer never
// supplies a path, a desktop source ID or image data: files are chosen in main's picker, the
// clipboard is read by main, and a window is named by a short-lived main-issued token.

/** Where a composer attachment came from. */
export type AttachmentSource = 'screen' | 'window' | 'file' | 'clipboard'

/** The meeting's single composer attachment as the overlay sees it. `thumbnail` is a bounded
 *  PNG/JPEG data URL (at most 320 px and 96 KiB). */
export interface CaptureDraftView {
  meetingId: number
  token: string
  source: AttachmentSource
  /** Which screen or window was captured, the file name, or "Pasted image", so a wrong
   *  attachment is recognisable. */
  label: string
  thumbnail: string
  /** Pixel size of the image the agent receives. */
  width: number
  height: number
}

/** A failed attach leaves any previous draft in place. `cancelled`: the owner closed the file
 *  picker; nothing to show. */
export type CaptureAttachResult =
  { ok: true; draft: CaptureDraftView } | { ok: false; message: string; cancelled?: true }

/** One connected display the owner may grab. `isDefault`: the one under the overlay (what a
 *  grab without a display ID captures). */
export interface DisplayChoice {
  id: number
  label: string
  isDefault: boolean
}

/** One capturable window (Sanas's own windows are never listed). The token is valid for
 *  WINDOW_CHOICE_TTL_MS and only until the next list; it names exactly this window. */
export interface WindowChoice {
  token: string
  title: string
}

export const WINDOW_CHOICE_TTL_MS = 60_000
/** At most this many windows are listed. */
export const WINDOW_CHOICES_MAX = 30

/** Shown before opening main's image picker: the OS dialog is an ordinary window, so unlike
 *  the overlay it can appear in a screen share. */
export const IMAGE_PICKER_SHARE_WARNING =
  'The file picker is a normal window and may be visible if you are sharing your screen.'

/** Feedback for a direct capture, broadcast to the overlay (also fetched once on mount so a
 *  first-use hotkey that created the overlay cannot lose it). */
export interface CaptureStatus {
  meetingId: number | null
  phase: 'idle' | 'capturing' | 'analyzing' | 'failed'
  message: string
  /** Increases on every change, so a late reply cannot overwrite a newer status. */
  seq: number
}
