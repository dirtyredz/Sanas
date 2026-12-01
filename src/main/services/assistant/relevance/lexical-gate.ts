import { COMMON_WORDS } from './common-words'

// Lexical relevance terms (docs/plans/relevance-ask-chat-screenshots.md, A2): the past-meeting
// evidence gate (a hit reaches a prompt only when the exchange names enough of its specific
// terms) and the ranking of reference-doc sections once the identifier gate (doc-identifiers.ts)
// has opened. Deterministic, instant at request time, and auditable through the matched terms.

/** Minimum gate score for a past-meeting hit to be included (see `gateScore`). */
export const GATE_THRESHOLD = 5

const NEGATIONS = new Set(['not', 'no', 'without', 'except', 'besides', 'never'])
/** Terms this many words after a negation are dropped ("not about writeback"). */
const NEGATION_REACH = 3
const TOKEN = /[\p{L}\p{N}_][\p{L}\p{N}_.-]*[\p{L}\p{N}_]|[\p{L}\p{N}]/gu

export function tokens(text: string): string[] {
  return text.replace(/n['’]t\b/gi, ' not').match(TOKEN) ?? []
}

/** The text with every negation, and the words within its reach, blanked out. */
export function maskNegated(text: string): string {
  let reach = 0
  return text.replace(/n['’]t\b/gi, ' not').replace(TOKEN, (raw) => {
    if (NEGATIONS.has(raw.toLowerCase())) {
      reach = NEGATION_REACH
      return ' '
    }
    if (reach === 0) return raw
    reach--
    return ' '
  })
}

/** An identifier-shaped term counts double: a letter plus a digit, an underscore or an inner
 *  capital (AS9, writeback_change, oleLinkChar, X-NxA-Service). Plain capitals (API) do not. */
function weightOf(raw: string): number {
  return /\p{L}/u.test(raw) && (/[\d_]/.test(raw) || /\p{Ll}\p{Lu}/u.test(raw)) ? 2 : 1
}

/** The exchange's gate terms (lowercase) with their weights: no stopwords, common English or
 *  words under 3 characters, and nothing within reach of a negation. */
export function gateTerms(text: string): Map<string, number> {
  const terms = new Map<string, number>()
  let negatedUntil = -1
  tokens(text).forEach((raw, i) => {
    const term = raw.toLowerCase()
    if (NEGATIONS.has(term)) {
      negatedUntil = i + NEGATION_REACH
      return
    }
    if (i <= negatedUntil || term.length < 3 || COMMON_WORDS.has(term)) return
    terms.set(term, Math.max(terms.get(term) ?? 0, weightOf(raw)))
  })
  return terms
}

/** How often each lowercase term occurs in a text (a reference section). */
export function termCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const t of tokens(text)) {
    const term = t.toLowerCase()
    counts.set(term, (counts.get(term) ?? 0) + 1)
  }
  return counts
}

/** Every lowercase term a candidate text contains (a past-meeting hit). */
export function candidateTerms(text: string): Set<string> {
  return new Set(tokens(text).map((t) => t.toLowerCase()))
}

/** Sum of the weights of the exchange terms the candidate contains, and which they were. */
export function gateScore(
  exchange: ReadonlyMap<string, number>,
  candidate: ReadonlySet<string>,
): { score: number; matched: string[] } {
  const matched = [...exchange.keys()].filter((t) => candidate.has(t))
  return { score: matched.reduce((sum, t) => sum + exchange.get(t)!, 0), matched }
}

/** Whether the candidate passes the gate for this exchange. */
export function passesGate(exchange: ReadonlyMap<string, number>, candidateText: string): boolean {
  return gateScore(exchange, candidateTerms(candidateText)).score >= GATE_THRESHOLD
}
