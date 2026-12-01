import { jobReferenceBlock } from '../../../assistant/prompts/reference-doc'
import { selectSections } from '../../../assistant/relevance/section-ranking'
import type { TranscriptLine } from '../../../assistant/prompts/prompts'
import type { AssistSnapshot } from './suggestion-requests'

// Background sources for one request (docs/plans/relevance-ask-chat-screenshots.md, A2): the
// reference document sections, only when the current exchange names one of the document's
// identifiers (section-ranking.ts), plus the past-meeting evidence the retrieval worker already
// gated on the same exchange, and a record of exactly what was included, so validation reads the
// inclusion itself rather than guessing it from the answer's wording.

/** What one request included from background sources; empty lists mean nothing was. */
export interface SourcePull {
  reference: { index: number; heading: string; matched: string[] }[]
  /** The labels of the past-meeting snippets, as rendered (history/live/excerpts.ts). */
  pastMeetings: string[]
}

/** The finals every lane adds to its own exchange text. */
const EXCHANGE_FINALS = 3

/** The full exchange both background gates read (reference sections here, past meetings in the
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
  const pulled = snap.reference
    ? selectSections(snap.reference, exchangeText(exchange, snap.window))
    : []
  return {
    context: jobReferenceBlock(pulled.map((p) => p.section)) + evidence,
    sourcePull: {
      reference: pulled.map((p) => ({
        index: p.section.index,
        heading: p.section.heading,
        matched: p.matched,
      })),
      pastMeetings: evidence.match(EVIDENCE_LABEL) ?? [],
    },
  }
}
