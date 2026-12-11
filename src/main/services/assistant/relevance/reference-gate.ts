import {
  deriveIdentifiers,
  namedIdentifiers,
  termIdentifier,
  type DocIdentifier,
} from './doc-identifiers'

// Gated job background (docs/plans/relevance-ask-chat-screenshots.md, A2 gate (c) and amendment 9;
// docs/plans/as9-unprompted.md): the reference document, and in a work meeting the Project scope
// and Glossary. Identifiers are derived once at Start; per request the identifier gate alone
// decides WHETHER a block is attached, and when it opens the WHOLE block goes in, so a request on
// its subject sees every fact the ungated prompt did.

/** A gated background text (the reference document, or the work-mode job background), prepared
 *  at Start. */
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

/** The work-mode Project scope and Glossary (rendered `text`): their vocabulary is the
 *  background's own identifiers, its name-like glossary terms and the reference document's
 *  identifiers, so an exchange that would open the reference document opens this too. */
export function indexJobBackground(
  text: string,
  glossaryTerms: readonly string[],
  reference: ReferenceIndex,
  platform: readonly string[] = [],
): ReferenceIndex {
  const own = indexReferenceDoc(text, platform)
  if (!own.text) return own
  const found = new Map<string, DocIdentifier>()
  const terms = glossaryTerms.map((t) => termIdentifier(t, platform, reference.text))
  for (const id of [...own.identifiers, ...terms, ...reference.identifiers])
    if (id && !found.has(id.term.toLowerCase())) found.set(id.term.toLowerCase(), id)
  return { text: own.text, identifiers: [...found.values()] }
}

/** The identifiers this exchange names: empty means the text stays out, anything else
 *  means the whole text is attached. */
export function referenceGate(index: ReferenceIndex, exchange: string): string[] {
  return namedIdentifiers(index.identifiers, exchange).map((id) => id.term)
}
