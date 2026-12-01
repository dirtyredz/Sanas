import { namedIdentifiers } from './doc-identifiers'
import { gateTerms } from './lexical-gate'
import type { PulledSection, ReferenceIndex, ReferenceSection } from './reference-sections'

// Which reference-doc sections a request attaches (docs/plans/relevance-ask-chat-screenshots.md,
// A2 gate (c)). The identifier gate decides WHETHER the document is attached: nothing unless
// the exchange names one of its identifiers. Ranking then decides WHICH sections: BM25 over the
// named identifiers and the exchange's other terms, so a short section dense in a rare term
// beats a long one that mentions everything once.

/** The only cap is characters (about 5k tokens): sections run from a few hundred characters to
 *  several thousand, so a section count bounds nothing useful, and on the AS9 doc a 3-section cap
 *  left a mapped fact's section out of most broad questions (DECISIONS, A2 gate (c)). */
const MAX_CHARS = 20_000
/** A named identifier outweighs an ordinary shared term of the same rarity. */
const IDENTIFIER_WEIGHT = 2
const K1 = 1.2
const B = 0.75

interface Query {
  label: string
  weight: number
  /** Occurrences in a section. */
  tf: (s: ReferenceSection) => number
}

const occurrences = (pattern: RegExp, text: string): number =>
  text.match(new RegExp(pattern.source, 'giu'))?.length ?? 0

/** The sections to attach for this exchange: none unless it names one of the document's
 *  identifiers; then the best-ranked sections holding a named identifier (ties in document
 *  order), within the character cap. */
export function selectSections(index: ReferenceIndex, exchange: string): PulledSection[] {
  const named = namedIdentifiers(index.identifiers, exchange)
  if (!named.length) return []
  const sections = index.sections
  const queries: Query[] = [
    ...named.map((id) => ({
      label: id.term,
      weight: IDENTIFIER_WEIGHT,
      tf: (s: ReferenceSection) => occurrences(id.pattern, s.text),
    })),
    ...[...gateTerms(exchange)]
      .filter(([t]) => !named.some((id) => id.pattern.test(t)))
      .map(([t, w]) => ({ label: t, weight: w, tf: (s: ReferenceSection) => s.terms.get(t) ?? 0 })),
  ]
  const avgLength = sections.reduce((sum, s) => sum + s.text.length, 0) / sections.length
  const tfs = queries.map((q) => sections.map(q.tf))
  const idfs = tfs.map((row) => {
    const df = row.filter((tf) => tf > 0).length
    return Math.log(1 + (sections.length - df + 0.5) / (df + 0.5))
  })
  const scored = sections
    .map((s, i) => {
      const norm = K1 * (1 - B + (B * s.text.length) / avgLength)
      let score = 0
      const matched: string[] = []
      queries.forEach((q, j) => {
        const tf = tfs[j][i]
        if (!tf) return
        score += q.weight * idfs[j] * ((tf * (K1 + 1)) / (tf + norm))
        matched.push(q.label)
      })
      return { section: s, score, matched, held: named.filter((_, j) => tfs[j][i] > 0).length }
    })
    .filter((s) => s.held > 0)
    .sort((a, b) => b.score - a.score || a.section.index - b.section.index)
  const pulled: PulledSection[] = []
  let chars = 0
  for (const { section: s, matched } of scored) {
    if (chars + s.text.length > MAX_CHARS) continue
    pulled.push({ section: s, matched })
    chars += s.text.length
  }
  return pulled
}
