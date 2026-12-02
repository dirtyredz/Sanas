import { jobReferenceBlock } from '../../../assistant/prompts/reference-doc'
import { referenceGate } from '../../../assistant/relevance/reference-gate'
import type { TranscriptLine } from '../../../assistant/prompts/prompts'
import type { AssistSnapshot } from './suggestion-requests'

// Background sources for one request (docs/plans/relevance-ask-chat-screenshots.md, A2): the
// whole reference document, only when the current exchange names one of its identifiers
// (reference-gate.ts), plus the past-meeting evidence the retrieval worker already gated on the
// same exchange, and a record of exactly what was included, so validation reads the inclusion
// itself rather than guessing it from the answer's wording.

/** What one request included from background sources; empty lists mean nothing was. */
export interface SourcePull {
  /** The document identifiers the exchange named; non-empty means the whole document went in. */
  reference: string[]
  /** The labels of the past-meeting snippets, as rendered (history/live/excerpts.ts). */
  pastMeetings: string[]
}

/** The finals every lane adds to its own exchange text. */
const EXCHANGE_FINALS = 3

/** The full exchange both background gates read (the reference doc here, past meetings in the
 *  retrieval worker): the request's own text plus the last finals. */
export function exchangeText(own: string, window: readonly TranscriptLine[]): string {
  return [own, ...window.slice(-EXCHANGE_FINALS).map((l) => l.text)].join('\n')
}
const EVIDENCE_LABEL = /^\[(?:transcript|generated summary): .*\]$/gm

/** The background block for a request whose own exchange text is `exchange` (the anchor turn
 *  and the questions it carries, the question, or the typed request), appended to its user
 *  content, and the record of what it holds. */
export function pullSources(
  snap: Pick<AssistSnapshot, 'reference' | 'window'>,
  exchange: string,
  evidence = '',
): { context: string; sourcePull: SourcePull } {
  const named = snap.reference
    ? referenceGate(snap.reference, exchangeText(exchange, snap.window))
    : []
  return {
    context: (named.length ? jobReferenceBlock(snap.reference!.text) : '') + evidence,
    sourcePull: { reference: named, pastMeetings: evidence.match(EVIDENCE_LABEL) ?? [] },
  }
}
