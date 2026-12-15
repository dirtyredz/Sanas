import {
  CHAT_MESSAGE_MAX_CHARS,
  CHAT_PINS_MAX_CHARS,
  type ChatPinRemoveRequest,
  type ChatPinRequest,
  type ChatSendRequest,
} from '@shared/live-controls/chat'
import { requireCaptureToken } from '../screen-capture/screen-capture-validation'
import { requireId } from '../validate'

// Agent Chat payloads from the overlay. Each is rebuilt field by field, so extra properties
// never reach the facade. Error messages never echo the owner's text.

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return value as Record<string, unknown>
}

function boundedText(value: unknown, max: number, empty: string): string {
  if (typeof value !== 'string') throw new Error('Expected text.')
  const trimmed = value.trim()
  if (!trimmed) throw new Error(empty)
  if (trimmed.length > max) throw new Error(`Text must be at most ${max} characters.`)
  return trimmed
}

/** Text is required unless an attachment is sent (then it may be empty). */
export function requireChatSend(raw: unknown): ChatSendRequest {
  const r = object(raw)
  const meetingId = requireId(r.meetingId, 'meetingId')
  if (r.attachmentToken === undefined)
    return { meetingId, text: boundedText(r.text, CHAT_MESSAGE_MAX_CHARS, 'Type a message first.') }
  const attachmentToken = requireCaptureToken(r.attachmentToken)
  const text =
    typeof r.text === 'string' && !r.text.trim()
      ? ''
      : boundedText(r.text, CHAT_MESSAGE_MAX_CHARS, 'Type a message first.')
  return { meetingId, text, attachmentToken }
}

export function requireChatPin(raw: unknown): ChatPinRequest {
  const r = object(raw)
  return {
    meetingId: requireId(r.meetingId, 'meetingId'),
    text: boundedText(r.text, CHAT_PINS_MAX_CHARS, 'A pinned note needs some text.'),
  }
}

export function requireChatPinRemove(raw: unknown): ChatPinRemoveRequest {
  const r = object(raw)
  return { meetingId: requireId(r.meetingId, 'meetingId'), pinId: requireId(r.pinId, 'pinId') }
}
