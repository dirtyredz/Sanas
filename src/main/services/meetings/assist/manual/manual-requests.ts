import type { Admission, ManualRequest } from '@shared/live-controls/types'
import type { SuggestionGroundingRow } from '../../../../db/repos/suggestion/suggestion-grounding'
import { compactContract } from '../../../assistant/contracts/compact-contract'
import {
  AUDIENCE_INSTRUCTION,
  DETAIL_INSTRUCTION,
  TYPED_INSTRUCTION,
} from '../../../assistant/live-controls/prompts'
import {
  CAPTURE_DETAIL_NOTE,
  CAPTURE_INSTRUCTION,
  CAPTURE_MAX_TOKENS,
  TYPED_CAPTURE_INSTRUCTION,
} from '../../../assistant/live-controls/capture-prompts'
import type { AssistImage } from '../../../assistant/types'
import { renderTranscriptWindow } from '../../../turns/transcript-format'
import {
  answerBase,
  assistReady,
  meetingContext,
  type AssistSettings,
  type AssistSnapshot,
} from '../suggestion/suggestion-requests'
import type { SuggestionHandle, SuggestionRequest } from '../suggestion/suggestion-runner'
import { pullSources } from '../suggestion/source-pull'

/** A request that carries a screenshot. Built only in main, from a fresh capture or a
 *  main-owned composer draft — never from renderer input directly. */
export interface CaptureInput {
  meetingId: number
  kind: 'capture'
  /** The typed question when the screen was attached in the composer. */
  text?: string
  image: AssistImage
}
export type AssistInput = ManualRequest | CaptureInput

export interface ManualAdmissionDeps {
  canStart(): boolean
  settings(): AssistSettings
  detailSource(meetingId: number, sourceSuggestionId: number): SuggestionGroundingRow
  existingDetail(meetingId: number, sourceSuggestionId: number): number | undefined
  admitted(): void
  start(request: SuggestionRequest): SuggestionHandle | null
  /** A typed request's past-meeting evidence: the caller searches, holds the lane and calls
   *  `dispatch` once the evidence is frozen (or never, when the request went stale). False when
   *  nothing is searched, so the request starts at once. */
  typedEvidence?(text: string, dispatch: (evidence: string) => void): boolean
}

/** A detail request may expand a screenshot answer, so it gets at least the capture budget
 *  (prose plus one fix block); one owner for the number: capture-prompts.ts. */
const DETAIL_MAX_TOKENS = CAPTURE_MAX_TOKENS

export function manualRequest(
  snap: AssistSnapshot,
  settings: AssistSettings,
  input: AssistInput,
  source?: SuggestionGroundingRow,
  evidence = '',
): SuggestionRequest {
  const base = answerBase(snap, settings, 'hotkey', input.kind)
  const context = renderTranscriptWindow(snap.window, 12000, snap.names) + meetingContext(snap)
  if (input.kind === 'detail') {
    if (
      !source ||
      source.meetingId !== input.meetingId ||
      source.purpose !== 'answer' ||
      (source.manualKind && source.manualKind !== 'typed' && source.manualKind !== 'capture') ||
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
        (source.manualKind === 'capture' ? '\n' + CAPTURE_DETAIL_NOTE : ''),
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
      requestText: question || undefined,
      maxTokens: CAPTURE_MAX_TOKENS,
      // one explicit action, one provider call: a screenshot is never resent behind the
      // owner's back. This builder owns the decision; the provider just honours maxRetries.
      maxRetries: 0,
      userContent:
        (question ? TYPED_CAPTURE_INSTRUCTION : CAPTURE_INSTRUCTION) +
        '\n' +
        context +
        (question ? '\n<typed-request>\n' + question + '\n</typed-request>' : '') +
        sources.context,
    }
  }
  if (input.kind === 'audience') {
    const sources = pullSources(snap, '')
    return {
      ...base,
      effort: 'low',
      maxTokens: 200,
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

export function admitManual(
  deps: ManualAdmissionDeps,
  snap: AssistSnapshot | null,
  input: AssistInput,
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
  const request = manualRequest(snap, deps.settings(), input, source)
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
    input.kind === 'typed' &&
    deps.typedEvidence?.(input.text, (evidence) => {
      deps.start(manualRequest(snap, deps.settings(), input, undefined, evidence))
    })
  )
    return { accepted: true }
  return deps.start(request)
    ? { accepted: true }
    : { accepted: false, reason: 'busy', message: 'A requested answer is already running.' }
}
