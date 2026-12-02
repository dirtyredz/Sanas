import { COMMON_WORDS } from './common-words'

// Lexical relevance helpers (docs/plans/relevance-ask-chat-screenshots.md, A2): the tokenizer
// and negation masking the identifier gates share (doc-identifiers.ts, past-meeting-gate.ts),
// and the exchange's gate words, which search past meetings when a job has no reference
// document or glossary (history/live/policy.ts). Deterministic and instant at request time.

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

/** The exchange's gate words (lowercase, first-seen order): no stopwords, common English or
 *  words under 3 characters, and nothing within reach of a negation. */
export function gateTerms(text: string): string[] {
  return [
    ...new Set(
      tokens(maskNegated(text))
        .map((t) => t.toLowerCase())
        .filter((t) => t.length >= 3 && !COMMON_WORDS.has(t)),
    ),
  ]
}
