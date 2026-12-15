import type { ChatAdmission, ChatSendRequest } from '@shared/live-controls/chat'

// The typed composer's pure state: draft text, admission pending/error, and the rules for what
// a send, a refusal or a key press does to them. The hook in useOverlayComposer.ts owns lifetime.

export interface ComposerState {
  draft: string
  pending: boolean
  error: string
}

export type ComposerEvent =
  | { type: 'begin' | 'reset' }
  | { type: 'edit'; text: string }
  | { type: 'result'; result: ChatAdmission }
  | { type: 'failure'; message: string }

export const EMPTY_COMPOSER: ComposerState = { draft: '', pending: false, error: '' }

export function composerReducer(state: ComposerState, event: ComposerEvent): ComposerState {
  switch (event.type) {
    case 'reset':
      return EMPTY_COMPOSER
    case 'edit':
      return { ...state, draft: event.text, error: '' }
    case 'begin':
      return { ...state, pending: true, error: '' }
    case 'failure':
      return { ...state, pending: false, error: event.message }
    case 'result':
      return {
        ...state,
        pending: false,
        draft: event.result.accepted ? '' : state.draft,
        error: event.result.accepted
          ? ''
          : event.result.reason === 'attachment-expired'
            ? 'Attachment expired — attach it again'
            : event.result.message,
      }
  }
}

/** Enter sends; Shift+Enter is a newline; nothing fires mid-IME. Escape is the shell's. */
export function composerAction(key: string, shift: boolean, composing: boolean): 'submit' | null {
  if (composing) return null
  return key === 'Enter' && !shift ? 'submit' : null
}

/** After a send: an accepted request consumed the attachment; an expired one is gone in main.
 *  Any other refusal keeps both the text and the attachment for another try. */
export function attachmentAfterSend(result: ChatAdmission): 'keep' | 'clear' {
  return result.accepted || result.reason === 'attachment-expired' ? 'clear' : 'keep'
}

export type SubmitOutcome =
  | { type: 'stale' }
  | { type: 'result'; result: ChatAdmission; clearAttachment: boolean }
  | { type: 'failure'; message: string }

/** Sends a message with optional image, or an image alone. A reply that lands after the meeting changed is `stale`: it must
 *  not clear or refill the next meeting's draft. */
export async function submitComposer(
  input: ChatSendRequest,
  deps: {
    send: (request: ChatSendRequest) => Promise<ChatAdmission>
    isCurrent: (meetingId: number) => boolean
  },
): Promise<SubmitOutcome> {
  try {
    const result = await deps.send(input)
    if (!deps.isCurrent(input.meetingId)) return { type: 'stale' }
    return {
      type: 'result',
      result,
      clearAttachment: attachmentAfterSend(result) === 'clear',
    }
  } catch {
    if (!deps.isCurrent(input.meetingId)) return { type: 'stale' }
    return { type: 'failure', message: 'Send failed. Check the meeting and try again.' }
  }
}

export function pasteImage(
  event: { clipboardData: { items: ArrayLike<{ type: string }> }; preventDefault(): void },
  attach: () => void,
) {
  if (!Array.from(event.clipboardData.items).some((item) => item.type.startsWith('image/'))) return
  event.preventDefault()
  attach()
}
