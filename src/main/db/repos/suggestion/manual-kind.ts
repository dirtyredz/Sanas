import type { ManualKind } from '@shared/live-controls/types'

// Persistence without a schema change (owner scope cut, docs/plans/screen-capture.md §8):
// the suggestions CHECK constraint only allows 'typed' | 'detail' | 'audience', so an image
// answer is stored as 'typed' and its request text carries a fixed marker: a screen answer
// 'capture' and a file or pasted-image answer 'attachment' each have their own. Only the
// repositories use these two functions.

export const CAPTURE_REQUEST_MARKER = '[Screen capture]'
export const ATTACHMENT_REQUEST_MARKER = '[Attachment]'

type ImageKind = 'capture' | 'attachment'
const MARKERS: Record<ImageKind, string> = {
  capture: CAPTURE_REQUEST_MARKER,
  attachment: ATTACHMENT_REQUEST_MARKER,
}

/** What an image answer's kind and request text look like on disk. */
export function storedManualKind(
  manualKind: ManualKind | null | undefined,
  requestText: string | null | undefined,
): { manualKind: Exclude<ManualKind, ImageKind> | null; requestText: string | null } {
  if (manualKind !== 'capture' && manualKind !== 'attachment')
    return { manualKind: manualKind ?? null, requestText: requestText ?? null }
  const marker = MARKERS[manualKind]
  const text = requestText?.trim()
  return { manualKind: 'typed', requestText: text ? `${marker} ${text}` : marker }
}

/** The inverse of `storedManualKind` for a row read back from the database. */
export function readManualKind(
  manualKind: ManualKind | null | undefined,
  requestText: string | null | undefined,
): { manualKind: ManualKind | null; requestText: string | null } {
  if (manualKind === 'typed' && requestText) {
    for (const kind of ['capture', 'attachment'] as const) {
      const marker = MARKERS[kind]
      if (requestText.startsWith(marker))
        return { manualKind: kind, requestText: requestText.slice(marker.length).trim() || null }
    }
  }
  return { manualKind: manualKind ?? null, requestText: requestText ?? null }
}
