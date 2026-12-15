import type { LiveSuggestionTags } from '@shared/live-controls/types'
import type { AssistRequest } from '../../../assistant/types'
import type { StoredSuggestion, SuggestionRequest } from './suggestion-runner'

// What one suggestion run sends versus what it keeps. The provider sees the private input
// (steering, a chat message) around the replayable prompt; the database, the request text and
// every event see only the replayable part. This is the one place that line is drawn: nothing
// private may reach `promptWindow`, `requestText` or a log (docs/DECISIONS.md, 2026-12-14).

/** Ephemeral text that reaches the provider for this one call and is never stored or replayed. */
export interface PrivateInput {
  /** Placed before the replayable prompt (the bounded steering block). */
  lead?: string
  /** Placed after the replayable prompt (the owner's chat message). */
  tail?: string
}

/** The user turn the provider receives: private lead, replayable prompt, private tail. With no
 *  private input this is exactly `userContent`. */
export function providerUserContent(
  req: Pick<SuggestionRequest, 'userContent' | 'privateInput'>,
): string {
  const lead = req.privateInput?.lead
  const tail = req.privateInput?.tail
  if (!lead && !tail) return req.userContent
  return [lead, req.userContent, tail].filter((part) => !!part).join('\n\n')
}

/** The provider request for run `suggestionId`, without the run's own signal and callbacks. */
export function providerInput(
  req: SuggestionRequest,
  suggestionId: number,
): Omit<AssistRequest, 'signal' | 'onDelta' | 'onUsage' | 'onTiming'> {
  return {
    diagnostic: {
      suggestionId,
      purpose: req.purpose,
      manualKind: req.manualKind ?? undefined,
      turns: req.diagnosticTurns,
    },
    apiKey: req.apiKey,
    workspaceId: req.workspaceId,
    model: req.model,
    system: req.system,
    cacheableContext: req.cacheableContext,
    userContent: providerUserContent(req),
    image: req.image,
    maxTokens: req.maxTokens,
    effort: req.effort,
    timeoutMs: req.timeoutMs,
    maxRetries: req.maxRetries,
  }
}

/** The durable metadata a run's events and stored row both carry. */
export function runMetadata(
  req: SuggestionRequest,
): Pick<
  StoredSuggestion,
  'contextRevision' | 'groundingContextId' | 'sourceSuggestionId' | 'manualKind' | 'requestText'
> {
  return {
    contextRevision: req.contextRevision,
    groundingContextId: req.groundingContextId,
    sourceSuggestionId: req.sourceSuggestionId,
    manualKind: req.manualKind,
    requestText: req.requestText,
  }
}

/** Transient provenance for events only; never stored. Absent fields stay absent. */
export function runTags(req: SuggestionRequest): LiveSuggestionTags {
  return {
    ...(req.steeringRevision === undefined ? {} : { steeringRevision: req.steeringRevision }),
    ...(req.chatTurnId === undefined ? {} : { chatTurnId: req.chatTurnId }),
  }
}

/** The row a completed run stores: the replayable prompt only, never the private input. */
export function storedSuggestion(req: SuggestionRequest, text: string): StoredSuggestion {
  return {
    ...runMetadata(req),
    meetingId: req.meetingId,
    tMs: req.atMs,
    trigger: req.trigger,
    purpose: req.purpose,
    promptWindow: req.userContent,
    text,
  }
}
