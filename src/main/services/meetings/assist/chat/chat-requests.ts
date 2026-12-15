import type { AttachmentSource } from '@shared/live-controls/capture'
import {
  ATTACHMENT_DEFAULT_REQUEST,
  type ChatAdmission,
  type ChatTurn,
} from '@shared/live-controls/chat'
import type { AssistImage } from '../../../assistant/types'
import type { Admission } from '@shared/live-controls/types'
import type { SuggestionEvent } from '@shared/types'
import { ChatResponseParser, type ChatResponse } from '../../../assistant/contracts/chat-response'
import type { ChatInput, ManualRun } from '../manual/manual-requests'
import type {
  SuggestionLifecycle,
  SuggestionOutcome,
  SuggestionSplit,
} from '../suggestion/suggestion-runner'
import type { MeetingChat } from './meeting-chat'

// One Agent Chat Send, from admission to the turn's final state. The message is proposed, then
// admitted on the requested lane like a typed question (manual-requests.ts); only an admitted
// message joins the thread and becomes the active instruction, so a losing send changes nothing.
// The one provider stream is split: the suggestion goes through the runner as an ordinary
// requested card, the reply streams into the thread. The turn ends from the run's settled
// outcome, because a provider failure never reaches the split's `finish`.

interface ChatRequestDeps {
  chat: MeetingChat
  /** Requested-lane admission (LiveSession → admitManual). May throw when the meeting ended. */
  admit(input: ChatInput, run: ManualRun): Admission
  /** Wall-clock milliseconds for the turn's `sentAt`. */
  now(): number
}

/** An image sent with one message: it rides that message's single provider call and is never
 *  kept, so later turns carry only the metadata. */
export interface ChatAttachment {
  image: AssistImage
  source: AttachmentSource
  label: string
}

export function sendChat(
  deps: ChatRequestDeps,
  meetingId: number,
  message: string,
  attachment?: ChatAttachment,
): ChatAdmission {
  const { chat } = deps
  if (chat.activeMeeting() !== meetingId)
    return { accepted: false, reason: 'unavailable', message: 'This meeting is no longer active.' }
  // an attachment sent alone asks the default question and steers nothing later
  const steers = message.trim() !== '' || !attachment
  const text = steers ? message.trim() : ATTACHMENT_DEFAULT_REQUEST
  const turn = chat.propose(text, deps.now(), steers)
  if (attachment) turn.attachment = { source: attachment.source, label: attachment.label }
  const run = new ChatRun(chat, meetingId, turn, steers)
  let admission: Admission
  try {
    admission = deps.admit(
      {
        meetingId,
        kind: 'chat',
        text,
        turnId: turn.id,
        steering: steers ? chat.steering.preview() : chat.steering.snapshot(),
        exchanges: chat.promptExchanges(),
        ...(attachment ? { image: attachment.image, imageSource: attachment.source } : {}),
      },
      { split: run, lifecycle: run, dropped: () => run.dropped() },
    )
  } catch (e) {
    return { accepted: false, reason: 'unavailable', message: errorText(e) }
  }
  if (!admission.accepted)
    return {
      accepted: false,
      reason: admission.reason === 'busy' ? 'busy' : 'unavailable',
      message: admission.message,
    }
  run.commit()
  return { accepted: true, turnId: turn.id }
}

/** The split and lifecycle of one chat turn's run. */
class ChatRun implements SuggestionSplit, SuggestionLifecycle {
  private readonly parser = new ChatResponseParser()
  private response: ChatResponse | null = null
  private error = ''
  private committed = false

  constructor(
    private readonly chat: MeetingChat,
    private readonly meetingId: number,
    private readonly turn: ChatTurn,
    private readonly steers: boolean,
  ) {}

  commit(): void {
    this.committed = true
    this.chat.commit(this.turn, this.steers)
  }

  push(delta: string): string {
    const parts = this.parser.push(delta)
    this.reply(parts.reply)
    return parts.suggestion
  }

  finish(raw: string): string {
    const { response, replyRest } = this.parser.finish(raw)
    this.response = response
    this.reply(replyRest)
    return response.suggestion
  }

  valid(): boolean {
    return this.chat.activeMeeting() === this.meetingId
  }

  event(event: SuggestionEvent): void {
    if (event.kind === 'start') {
      this.turn.suggestionId = event.suggestionId
      this.publish()
    } else if (event.kind === 'error') this.error = event.text
  }

  settled(outcome: SuggestionOutcome): void {
    const r = this.response
    if (r && outcome === 'done')
      this.end(
        r.status === 'complete' ? 'done' : 'partial',
        r.status === 'complete'
          ? undefined
          : 'The suggestion arrived, but the agent sent no reply.',
      )
    else if (this.turn.reply)
      this.end(
        'partial',
        r
          ? 'The agent replied, but no suggestion came back.'
          : `The reply was cut off: ${this.error || 'the request ended early.'}`,
      )
    else this.end('failed', this.error || 'No answer returned. Try again.')
  }

  /** A deferred dispatch never started (cancelled, or the meeting or lane changed while past
   *  meetings were searched). */
  dropped(): void {
    this.end('failed', 'The message was cancelled before it was sent. Try again.')
  }

  private reply(text: string): void {
    if (!text) return
    this.turn.reply += text
    if (this.committed) this.chat.appendReply(this.turn.id, text)
  }

  private end(status: ChatTurn['status'], notice?: string): void {
    this.turn.status = status
    if (notice) this.turn.notice = notice
    this.publish()
  }

  private publish(): void {
    if (this.committed) this.chat.update(this.meetingId, this.turn)
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
