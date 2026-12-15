import { useCallback, useLayoutEffect, useReducer } from 'react'
import type { CaptureAttachResult, CaptureDraftView } from '@shared/live-controls/capture'

// The composer's image attachment. Main owns the image; this only tracks the thumbnail and
// token main issued, so the composer can show, replace, remove and send it. The state lives for
// one meeting: a reply for an earlier meeting is ignored.

export interface CaptureDraftState {
  meetingId: number | null
  draft: CaptureDraftView | null
  attaching: boolean
  error: string
}

export type CaptureDraftEvent =
  | { type: 'meeting'; meetingId: number | null }
  | { type: 'attaching'; meetingId: number }
  | { type: 'attached'; meetingId: number; result: CaptureAttachResult }
  | { type: 'failed'; meetingId: number; message: string }
  /** Removed by the owner, consumed by an accepted send, or refused as expired by main. */
  | { type: 'cleared'; error?: string }

export const EMPTY_CAPTURE_DRAFT: CaptureDraftState = {
  meetingId: null,
  draft: null,
  attaching: false,
  error: '',
}

export function captureDraftReducer(
  state: CaptureDraftState,
  event: CaptureDraftEvent,
): CaptureDraftState {
  if (event.type === 'meeting')
    return event.meetingId === state.meetingId
      ? state
      : { ...EMPTY_CAPTURE_DRAFT, meetingId: event.meetingId }
  if ('meetingId' in event && event.meetingId !== state.meetingId) return state
  switch (event.type) {
    case 'attaching':
      return { ...state, attaching: true, error: '' }
    case 'attached':
      // a failed replacement keeps the previous attachment (main kept it too)
      return event.result.ok
        ? { ...state, draft: event.result.draft, attaching: false, error: '' }
        : { ...state, attaching: false, error: event.result.cancelled ? '' : event.result.message }
    case 'failed':
      return { ...state, attaching: false, error: event.message }
    case 'cleared':
      return { ...state, draft: null, attaching: false, error: event.error ?? '' }
  }
}

export type Acquisition =
  | { source: 'screen'; displayId?: number }
  | { source: 'window'; token: string }
  | { source: 'file' | 'clipboard' }

export function acquire(api: Window['sanas']['screenCapture'], id: number, choice: Acquisition) {
  switch (choice.source) {
    case 'screen':
      return choice.displayId === undefined ? api.attach(id) : api.attach(id, choice.displayId)
    case 'window':
      return api.attachWindow(id, choice.token)
    case 'file':
      return api.attachFile(id)
    case 'clipboard':
      return api.attachClipboard(id)
  }
}

export interface CaptureDraft {
  state: CaptureDraftState
  attach(choice: Acquisition): Promise<void>
  remove(): Promise<void>
  cleared(error?: string): void
}

export function useCaptureDraft(meetingId: number | null): CaptureDraft {
  const [state, dispatch] = useReducer(captureDraftReducer, {
    ...EMPTY_CAPTURE_DRAFT,
    meetingId,
  })
  useLayoutEffect(() => dispatch({ type: 'meeting', meetingId }), [meetingId])
  const attach = useCallback(
    async (choice: Acquisition): Promise<void> => {
      if (meetingId === null) return
      dispatch({ type: 'attaching', meetingId })
      try {
        const result = await acquire(window.sanas.screenCapture, meetingId, choice)
        dispatch({ type: 'attached', meetingId, result })
      } catch {
        dispatch({ type: 'failed', meetingId, message: 'Could not attach the image. Try again.' })
      }
    },
    [meetingId],
  )
  const remove = useCallback(async (): Promise<void> => {
    const draft = state.draft
    dispatch({ type: 'cleared' })
    if (draft)
      await window.sanas.screenCapture.discard(draft.meetingId, draft.token).catch(() => {})
  }, [state.draft])
  const cleared = useCallback((error?: string) => dispatch({ type: 'cleared', error }), [])
  return { state, attach, remove, cleared }
}
