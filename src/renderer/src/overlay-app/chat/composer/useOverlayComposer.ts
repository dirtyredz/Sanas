import { useCallback, useLayoutEffect, useReducer, useRef } from 'react'
import { useCaptureDraft, type Acquisition, type CaptureDraft } from '../../capture/useCaptureDraft'
import {
  EMPTY_COMPOSER,
  composerReducer,
  submitComposer,
  type ComposerState,
} from './composer-state'

export interface OverlayComposerModel {
  meetingId: number | null
  state: ComposerState
  attachment: CaptureDraft
  canAttach: boolean
  attach(choice: Acquisition): void
  canSend: boolean
  edit(text: string): void
  submit(): Promise<void>
  inputRef: React.RefObject<HTMLTextAreaElement | null>
}

/** Owns the typed draft and its image attachment for one meeting. */
export function useOverlayComposer(meetingId: number | null, busy: boolean): OverlayComposerModel {
  const [state, dispatch] = useReducer(composerReducer, EMPTY_COMPOSER)
  const attachment = useCaptureDraft(meetingId)
  const meetingRef = useRef(meetingId)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  meetingRef.current = meetingId
  useLayoutEffect(() => dispatch({ type: 'reset' }), [meetingId])

  const canAttach = meetingId !== null && !state.pending && !attachment.state.attaching
  function attach(choice: Acquisition) {
    if (!canAttach) return
    dispatch({ type: 'edit', text: state.draft })
    void attachment.attach(choice)
    inputRef.current?.focus()
  }
  const attached = attachment.state.draft
  const canSend = canAttach && (attached ? !busy : !!state.draft.trim())
  const { cleared } = attachment
  const submit = useCallback(async (): Promise<void> => {
    if (!canSend || meetingId === null) return
    dispatch({ type: 'begin' })
    const outcome = await submitComposer(
      { meetingId, text: state.draft, ...(attached ? { attachmentToken: attached.token } : {}) },
      {
        send: (request) => window.sanas.chat.send(request),
        isCurrent: (id) => meetingRef.current === id,
      },
    )
    if (outcome.type === 'stale') return
    if (outcome.type === 'failure') dispatch({ type: 'failure', message: outcome.message })
    else {
      dispatch({ type: 'result', result: outcome.result })
      if (outcome.clearAttachment) cleared()
    }
  }, [canSend, meetingId, state.draft, attached, cleared])

  const edit = useCallback((text: string) => dispatch({ type: 'edit', text }), [])
  return { canAttach, attach, meetingId, state, attachment, canSend, edit, submit, inputRef }
}
