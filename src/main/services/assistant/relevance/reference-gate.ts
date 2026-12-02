import { deriveIdentifiers, namedIdentifiers, type DocIdentifier } from './doc-identifiers'

// The job reference document as gated background (docs/plans/relevance-ask-chat-screenshots.md,
// A2 gate (c) and amendment 9): its identifiers are derived once at Start; per request the
// identifier gate alone decides WHETHER the document is attached, and when it opens the WHOLE
// document goes in, so a request on the doc's subject sees every fact the ungated prompt did.

/** The job's reference document, prepared at Start. */
export interface ReferenceIndex {
  text: string
  identifiers: readonly DocIdentifier[]
}

/** Derives the document's identifiers; `platform` names the job's own platform (its name and
 *  company line), which never opens the gate. */
export function indexReferenceDoc(doc: string, platform: readonly string[] = []): ReferenceIndex {
  const text = doc.trim()
  return { text, identifiers: text ? deriveIdentifiers(text, platform) : [] }
}

/** The identifiers this exchange names: empty means the document stays out, anything else
 *  means the whole document is attached. */
export function referenceGate(index: ReferenceIndex, exchange: string): string[] {
  return namedIdentifiers(index.identifiers, exchange).map((id) => id.term)
}
