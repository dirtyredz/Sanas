import { randomUUID } from 'crypto'
import {
  WINDOW_CHOICES_MAX,
  WINDOW_CHOICE_TTL_MS,
  type WindowChoice,
} from '@shared/live-controls/capture'
import { CAPTURE_TIMEOUT_MS, withDeadline } from './desktop'
import { MAX_EDGE, acquired, type AcquiredCapture, type EncodableImage } from './encode'

// Window capture: a bounded list of the owner's windows (never Sanas's own), each named by a
// short-lived opaque token, and a capture of exactly the chosen one. Identity is the desktop
// source ID, which stays in main; a window that closed (or a token that expired or was
// superseded by a newer list) fails visibly rather than capturing something else.

export interface WindowSource<I extends EncodableImage = EncodableImage> {
  id: string
  name: string
  thumbnail: I
}

export interface WindowSourceDeps<I extends EncodableImage = EncodableImage> {
  getSources(options: {
    types: ['window']
    thumbnailSize: { width: number; height: number }
    fetchWindowIcons: false
  }): Promise<WindowSource<I>[]>
  /** Desktop source IDs of Sanas's own windows (main, overlay, any other). */
  ownSourceIds(): string[]
  now(): number
  newToken?(): string
}

const GONE = 'That window is no longer available — choose it again.'
const MAX_TITLE_CHARS = 120

export class WindowSources<I extends EncodableImage = EncodableImage> {
  private choices = new Map<string, { id: string; title: string; expiresAt: number }>()

  constructor(private readonly deps: WindowSourceDeps<I>) {}

  /** Lists capturable windows. Replaces every earlier token. */
  async list(timeoutMs = CAPTURE_TIMEOUT_MS): Promise<WindowChoice[]> {
    const sources = await withDeadline(
      this.deps.getSources({
        types: ['window'],
        thumbnailSize: { width: 0, height: 0 },
        fetchWindowIcons: false,
      }),
      timeoutMs,
      'Listing windows took too long — try again.',
    )
    const own = new Set(this.deps.ownSourceIds())
    const expiresAt = this.deps.now() + WINDOW_CHOICE_TTL_MS
    this.choices = new Map()
    const result: WindowChoice[] = []
    for (const source of sources) {
      const title = source.name.trim()
      if (own.has(source.id) || !title) continue
      if (result.length >= WINDOW_CHOICES_MAX) break
      const token = (this.deps.newToken ?? randomUUID)()
      const bounded =
        title.length > MAX_TITLE_CHARS ? title.slice(0, MAX_TITLE_CHARS - 1) + '…' : title
      this.choices.set(token, { id: source.id, title: bounded, expiresAt })
      result.push({ token, title: bounded })
    }
    return result
  }

  /** Captures exactly the window `token` names. */
  async acquire(token: string, timeoutMs = CAPTURE_TIMEOUT_MS): Promise<AcquiredCapture> {
    const choice = this.choices.get(token)
    if (!choice || choice.expiresAt <= this.deps.now()) throw new Error(GONE)
    this.choices.delete(token)
    const sources = await withDeadline(
      this.deps.getSources({
        types: ['window'],
        thumbnailSize: { width: MAX_EDGE, height: MAX_EDGE },
        fetchWindowIcons: false,
      }),
      timeoutMs,
      'Capturing the window took too long — try again.',
    )
    const source = sources.find((s) => s.id === choice.id)
    if (!source) throw new Error(GONE)
    if (source.thumbnail.isEmpty())
      throw new Error(
        'Windows returned an empty capture (the window may be minimised) — try again.',
      )
    return acquired(source.thumbnail, 'window', choice.title)
  }

  /** The meeting changed: no listed window may be captured any more. */
  clear(): void {
    this.choices.clear()
  }
}
