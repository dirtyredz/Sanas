import type {
  AttachmentSource,
  CaptureAttachResult,
  CaptureStatus,
  DisplayChoice,
  WindowChoice,
} from '@shared/live-controls/capture'
type SanasApi = Window['sanas']

// Browser-preview Capture screen and composer attachments: fixed thumbnails, two displays,
// three windows and a canned diagnosis, so the overlay's capture and attachment UI can be
// exercised without Electron or a real screen. Like main, one draft per meeting: a new attach
// replaces it, and only the current token may be sent (MockDrafts, shared with mock-chat).

const DISPLAYS: DisplayChoice[] = [
  { id: 1, label: 'Preview (1920×1080)', isDefault: true },
  { id: 2, label: 'Side monitor (1080×1920)', isDefault: false },
]
const WINDOWS: WindowChoice[] = [
  { token: '00000000-0000-4000-9000-000000000001', title: 'Quarterly plan.pptx - PowerPoint' },
  { token: '00000000-0000-4000-9000-000000000002', title: 'build.log - Visual Studio Code' },
  { token: '00000000-0000-4000-9000-000000000003', title: 'Pricing - Google Chrome' },
]

/** The preview's single draft per meeting (metadata only, like main's view of it). */
export class MockDrafts {
  private readonly drafts = new Map<
    number,
    { token: string; source: AttachmentSource; label: string }
  >()
  private seq = 0

  put(meetingId: number, source: AttachmentSource, label: string): string {
    const token = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`
    this.drafts.set(meetingId, { token, source, label })
    return token
  }

  get(meetingId: number, token: string): { source: AttachmentSource; label: string } | undefined {
    const draft = this.drafts.get(meetingId)
    return draft && draft.token === token ? { source: draft.source, label: draft.label } : undefined
  }

  discard(meetingId: number, token: string): void {
    if (this.get(meetingId, token)) this.drafts.delete(meetingId)
  }
}

const THUMBNAIL =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#1e1e2e"/>' +
      '<text x="8" y="40" fill="#f38ba8" font-family="monospace" font-size="10">TypeError: x is undefined</text>' +
      '<text x="8" y="58" fill="#a6adc8" font-family="monospace" font-size="9">at load (app.ts:42)</text></svg>',
  )

const DIAGNOSIS = `**\`user\` is undefined when \`load()\` runs before login**

The visible error is \`TypeError: Cannot read properties of undefined (reading 'id')\` at \`app.ts:42\`.

Likely cause (inferred): \`load()\` is called before the session resolves, so \`user\` is still undefined.

\`\`\`ts
const id = user?.id
if (!id) return
\`\`\`

Verify: reload the page and confirm the error is gone from the console.`

let pushStatus: ((next: Omit<CaptureStatus, 'seq'>) => void) | null = null

/** Preview scenarios: put the capture status into a fixed phase. */
export function setMockCaptureStatus(next: Omit<CaptureStatus, 'seq'>): void {
  pushStatus?.(next)
}

export function mockScreenCapture(
  getMeetingId: () => number | null,
  emit: Parameters<SanasApi['assist']['onSuggestion']>[0],
  drafts: MockDrafts = new MockDrafts(),
): SanasApi['screenCapture'] {
  const listeners = new Set<(status: CaptureStatus) => void>()
  let status: CaptureStatus = { meetingId: null, phase: 'idle', message: '', seq: 0 }
  let seq = 20000
  const set = (next: Omit<CaptureStatus, 'seq'>): void => {
    status = { ...next, seq: status.seq + 1 }
    listeners.forEach((cb) => cb(status))
  }
  const live = (meetingId: number): void => {
    if (meetingId !== getMeetingId()) throw new Error('This meeting is no longer active.')
  }
  const attach = async (
    meetingId: number,
    source: AttachmentSource,
    label: string,
  ): Promise<CaptureAttachResult> => {
    await new Promise((r) => setTimeout(r, 300))
    if (meetingId !== getMeetingId())
      return { ok: false, message: 'This meeting is no longer active.' }
    const token = drafts.put(meetingId, source, label)
    return {
      ok: true,
      draft: { meetingId, token, source, label, thumbnail: THUMBNAIL, width: 1568, height: 882 },
    }
  }
  pushStatus = set
  return {
    capture: async (meetingId) => {
      if (meetingId !== getMeetingId()) {
        set({ meetingId, phase: 'failed', message: 'This meeting is no longer active.' })
        return {
          accepted: false,
          reason: 'unavailable',
          message: 'This meeting is no longer active.',
        }
      }
      set({ meetingId, phase: 'capturing', message: 'Capturing…' })
      await new Promise((r) => setTimeout(r, 400))
      const event = {
        suggestionId: ++seq,
        meetingId,
        trigger: 'hotkey' as const,
        purpose: 'answer' as const,
        manualKind: 'capture' as const,
        groundingContextId: 1,
      }
      emit({ ...event, kind: 'start', text: '' })
      set({
        meetingId,
        phase: 'analyzing',
        message: 'Screen captured: Preview (1920×1080) — analyzing…',
      })
      setTimeout(
        () => emit({ ...event, kind: 'done', storedSuggestionId: seq, text: DIAGNOSIS }),
        900,
      )
      return { accepted: true }
    },
    attach: async (meetingId, displayId) => {
      const display = DISPLAYS.find((d) =>
        displayId === undefined ? d.isDefault : d.id === displayId,
      )
      if (!display)
        return { ok: false, message: 'That screen is no longer connected — choose another.' }
      return attach(meetingId, 'screen', display.label)
    },
    displays: async (meetingId) => (live(meetingId), DISPLAYS),
    windows: async (meetingId) => (live(meetingId), WINDOWS),
    attachWindow: async (meetingId, windowToken) => {
      const window = WINDOWS.find((w) => w.token === windowToken)
      if (!window)
        return { ok: false, message: 'That window is no longer available — choose it again.' }
      return attach(meetingId, 'window', window.title)
    },
    attachFile: (meetingId) => attach(meetingId, 'file', 'architecture.png'),
    attachClipboard: (meetingId) => attach(meetingId, 'clipboard', 'Pasted image'),
    discard: async (meetingId, token) => drafts.discard(meetingId, token),
    getStatus: async () => status,
    onStatus: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
  }
}
