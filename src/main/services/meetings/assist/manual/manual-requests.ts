import type { Admission, ManualRequest } from '@shared/live-controls/types'
import type { SuggestionGroundingRow } from '../../../../db/repos/suggestion/suggestion-grounding'
import { compactContract } from '../../../assistant/contracts/compact-contract'
import {
  AUDIENCE_INSTRUCTION,
  AUDIENCE_MAX_TOKENS,
  DETAIL_INSTRUCTION,
  TYPED_INSTRUCTION,
} from '../../../assistant/live-controls/prompts'
import {
  ATTACHMENT_DETAIL_NOTE,
  CAPTURE_DETAIL_NOTE,
  CAPTURE_INSTRUCTION,
  CHAT_IMAGE_RULES,
  CAPTURE_MAX_TOKENS,
  TYPED_CAPTURE_INSTRUCTION,
} from '../../../assistant/live-controls/capture-prompts'
import {
  CHAT_INSTRUCTION,
  CHAT_MAX_TOKENS,
  chatTail,
  type ChatExchange,
} from '../../../assistant/live-controls/chat-prompts'
import type { AttachmentSource } from '@shared/live-controls/capture'
import type { AssistImage } from '../../../assistant/types'
import { renderTranscriptWindow } from '../../../turns/transcript-format'
import {
  answerBase,
  assistReady,
  meetingContext,
  type AssistSettings,
  type AssistSnapshot,
  type SnapshotSteering,
} from '../suggestion/suggestion-requests'
import type {
  SuggestionHandle,
  SuggestionLifecycle,
  SuggestionRequest,
  SuggestionSplit,
} from '../suggestion/suggestion-runner'
import { pullSources } from '../suggestion/source-pull'

/** A request that carries a screenshot. Built only in main, from a fresh capture or a
 *  main-owned composer draft — never from renderer input directly. */
export interface CaptureInput {
  meetingId: number
  kind: 'capture'
  /** The composer message sent with an attached screen. Like a chat message it reaches the
   *  provider as private input only: never `requestText`, `promptWindow` or an export. */
  text?: string
  image: AssistImage
}
/** An Agent Chat message (assist/chat/chat-requests.ts). Built only in main. The message, the
 *  steering and earlier exchanges reach the provider as private input; the stored card is a
 *  'typed' answer with no request text. */
export interface ChatInput {
  meetingId: number
  kind: 'chat'
  text: string
  turnId: number
  /** The revision this message sets once admitted, and the block its own request carries. */
  steering: SnapshotSteering
  /** Finished exchanges since the last Clear, oldest first (chat-prompts.ts selects). */
  exchanges: readonly ChatExchange[]
  /** An image sent with this message (from a main-owned composer draft): it rides this one
   *  provider call and is never stored or sent again. */
  image?: AssistImage
  /** What the image is, so a saved answer is classed as a screen or an attachment answer. */
  imageSource?: AttachmentSource
}
export type AssistInput = ManualRequest | CaptureInput | ChatInput

/** How an admitted request runs beyond what it asks: a split stream, the run's lifecycle, and
 *  a callback for a deferred dispatch that never starts. */
export interface ManualRun {
  split?: SuggestionSplit
  lifecycle?: SuggestionLifecycle
  dropped?(): void
}

export interface ManualAdmissionDeps {
  canStart(): boolean
  settings(): AssistSettings
  detailSource(meetingId: number, sourceSuggestionId: number): SuggestionGroundingRow
  existingDetail(meetingId: number, sourceSuggestionId: number): number | undefined
  admitted(): void
  start(request: SuggestionRequest, lifecycle?: SuggestionLifecycle): SuggestionHandle | null
  /** A typed or chat request's past-meeting evidence: the caller searches, holds the lane and
   *  calls `dispatch` once the evidence is frozen, with a `start` that runs on the held lane,
   *  or `dropped` when the request went stale. False when nothing is searched, so the request
   *  starts at once. */
  typedEvidence?(
    text: string,
    dispatch: (evidence: string, start: ManualAdmissionDeps['start']) => void,
    dropped?: () => void,
  ): boolean
}

/** A detail request may expand a screenshot answer, so it gets at least the capture budget
 *  (prose plus one fix block); one owner for the number: capture-prompts.ts. */
const DETAIL_MAX_TOKENS = CAPTURE_MAX_TOKENS

/** Source answers More detail may expand: plain ones and those that carried an image. */
const IMAGE_OR_TYPED: ReadonlySet<string> = new Set(['typed', 'capture', 'attachment'])

export function manualRequest(
  snap: AssistSnapshot,
  settings: AssistSettings,
  input: AssistInput,
  source?: SuggestionGroundingRow,
  evidence = '',
): SuggestionRequest {
  const base = answerBase(snap, settings, 'hotkey', manualKind(input))
  const context = renderTranscriptWindow(snap.window, 12000, snap.names) + meetingContext(snap)
  if (input.kind === 'detail') {
    if (
      !source ||
      source.meetingId !== input.meetingId ||
      source.purpose !== 'answer' ||
      (source.manualKind && !IMAGE_OR_TYPED.has(source.manualKind)) ||
      !source.groundingContextId
    )
      throw new Error('This answer cannot be expanded.')
    return {
      ...base,
      // historical detail replays durable grounding only: no current steering
      steeringRevision: undefined,
      privateInput: undefined,
      system: source.system,
      cacheableContext: source.cacheableContext,
      groundingContextId: source.groundingContextId,
      contextRevision: source.contextRevision,
      sourceSuggestionId: source.id,
      requestText: source.requestText,
      userContent:
        DETAIL_INSTRUCTION +
        '\n<original-request>\n' +
        source.promptWindow +
        '\n</original-request>\n<source-answer>\n' +
        source.text +
        '\n</source-answer>' +
        (source.manualKind === 'capture' ? '\n' + CAPTURE_DETAIL_NOTE : '') +
        (source.manualKind === 'attachment' ? '\n' + ATTACHMENT_DETAIL_NOTE : ''),
      maxTokens: DETAIL_MAX_TOKENS,
    }
  }
  if (input.kind === 'capture') {
    const question = input.text?.trim()
    const sources = pullSources(snap, question ?? '')
    return {
      ...base,
      sourcePull: sources.sourcePull,
      image: input.image,
      maxTokens: CAPTURE_MAX_TOKENS,
      // one explicit action, one provider call: a screenshot is never resent behind the
      // owner's back. This builder owns the decision; the provider just honours maxRetries.
      maxRetries: 0,
      // the steering lead (base) and the owner's question compose; the revision is base's
      ...(question
        ? {
            privateInput: {
              ...base.privateInput,
              tail: '<typed-request>\n' + question + '\n</typed-request>',
            },
          }
        : {}),
      userContent:
        (question ? TYPED_CAPTURE_INSTRUCTION : CAPTURE_INSTRUCTION) +
        '\n' +
        context +
        sources.context,
    }
  }
  if (input.kind === 'chat') {
    const sources = pullSources(snap, input.text, evidence)
    return {
      ...base,
      model: settings.answerModel,
      maxTokens: CHAT_MAX_TOKENS,
      // one Send, one provider call: a framed two-part stream is never retried behind the owner
      maxRetries: 0,
      sourcePull: sources.sourcePull,
      steeringRevision: input.steering.revision,
      chatTurnId: input.turnId,
      privateInput: {
        ...(input.steering.block ? { lead: input.steering.block } : {}),
        tail: chatTail(input.text, input.exchanges),
      },
      ...(input.image ? { image: input.image } : {}),
      userContent:
        CHAT_INSTRUCTION +
        (input.image ? '\n' + CHAT_IMAGE_RULES : '') +
        '\n' +
        context +
        '\n' +
        compactContract(snap.assistanceMode ?? 'interview') +
        sources.context,
    }
  }
  if (input.kind === 'audience') {
    const sources = pullSources(snap, '')
    return {
      ...base,
      effort: 'low',
      maxTokens: AUDIENCE_MAX_TOKENS,
      timeoutMs: 25000,
      userContent: AUDIENCE_INSTRUCTION + '\n' + context + sources.context,
      sourcePull: sources.sourcePull,
    }
  }
  const sources = pullSources(snap, input.text, evidence)
  return {
    ...base,
    requestText: input.text,
    sourcePull: sources.sourcePull,
    userContent:
      TYPED_INSTRUCTION +
      '\n' +
      context +
      '\n<typed-request>\n' +
      input.text +
      '\n</typed-request>\n' +
      compactContract(snap.assistanceMode ?? 'interview') +
      sources.context,
  }
}

/** How the stored card is classed: a chat message is a typed answer, a capture answer when it
 *  carried a screen or window grab, or an attachment answer when it carried an image file or a
 *  pasted image (so More detail knows the image was not kept and what to ask for). */
function manualKind(input: AssistInput): SuggestionRequest['manualKind'] {
  if (input.kind !== 'chat') return input.kind
  if (!input.image) return 'typed'
  return input.imageSource === 'file' || input.imageSource === 'clipboard'
    ? 'attachment'
    : 'capture'
}

export function admitManual(
  deps: ManualAdmissionDeps,
  snap: AssistSnapshot | null,
  input: AssistInput,
  run: ManualRun = {},
): Admission {
  if (!deps.canStart())
    return { accepted: false, reason: 'busy', message: 'A requested answer is already running.' }
  if (!snap || snap.meetingId !== input.meetingId)
    throw new Error('This meeting is no longer active.')
  if (input.kind === 'audience' && !snap.window.some((line) => line.text.trim()))
    return {
      accepted: false,
      reason: 'no-evidence',
      message: 'No recent discussion to base a question on yet.',
    }
  const source =
    input.kind === 'detail'
      ? deps.detailSource(input.meetingId, input.sourceSuggestionId)
      : undefined
  const build = (evidence?: string): SuggestionRequest => {
    const request = manualRequest(snap, deps.settings(), input, source, evidence)
    return run.split ? { ...request, split: run.split } : request
  }
  const request = build()
  if (input.kind === 'detail') {
    const existing = deps.existingDetail(input.meetingId, input.sourceSuggestionId)
    if (existing) return { accepted: true, storedSuggestionId: existing }
  }
  if (!assistReady(deps.settings()))
    return {
      accepted: false,
      reason: 'unavailable',
      message: 'No Anthropic API key set — add it in Settings.',
    }
  deps.admitted()
  if (
    (input.kind === 'typed' || input.kind === 'chat') &&
    deps.typedEvidence?.(
      input.text,
      (evidence, start) => {
        if (!start(build(evidence), run.lifecycle)) run.dropped?.()
      },
      run.dropped,
    )
  )
    return { accepted: true }
  return deps.start(request, run.lifecycle)
    ? { accepted: true }
    : { accepted: false, reason: 'busy', message: 'A requested answer is already running.' }
}
