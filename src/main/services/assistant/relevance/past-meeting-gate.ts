import { COMMON_WORDS } from './common-words'
import {
  namedIdentifiers,
  namesPlatform,
  shapedIdentifiers,
  termIdentifier,
  type DocIdentifier,
} from './doc-identifiers'
import { GENERIC_TERMS } from './identifier-terms'
import { tokens } from './lexical-gate'
import type { ReferenceIndex } from './reference-gate'

// The past-meeting evidence gate (docs/plans/past-meeting-gate-fix.md): an earlier meeting's
// passage reaches a prompt only when it shares an identifier the exchange names (AS9, 7200,
// Basic Auth), never on shared vocabulary. The vocabulary is built once at Start from the job's
// reference document and glossary; the exchange may add identifiers by shape alone (a code
// token or a 4+ digit number it says). Topic words (the doc's own vocabulary, with counts) only
// rank the search; they never open the gate.

export interface PastMeetingVocabulary {
  /** The reference document's identifiers plus the name-like glossary terms. */
  identifiers: readonly DocIdentifier[]
  /** Reference-doc and glossary words (`topicKey`) with how often they occur, minus generic
   *  technology words and the platform's own names; empty for a job with neither. */
  topics: ReadonlyMap<string, number>
  /** The job's own platform words (name, company): never an identifier. */
  platform: readonly string[]
}

const GENERIC_WORDS = new Set(GENERIC_TERMS)

/** A topic word's key: lowercase with one plural "s" dropped ("requests" = "request"). */
export function topicKey(word: string): string {
  const w = word.toLowerCase()
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
}

/** A plain word (letters only, 3+, not common English) that can be a topic term. */
export const topicWord = (w: string): boolean =>
  w.length >= 3 && /^\p{L}+$/u.test(w) && !COMMON_WORDS.has(w.toLowerCase())

export function pastMeetingVocabulary(
  reference: ReferenceIndex,
  glossary: readonly string[],
  platform: readonly string[],
): PastMeetingVocabulary {
  const identifiers = new Map(reference.identifiers.map((id) => [id.term.toLowerCase(), id]))
  for (const term of glossary) {
    const id = termIdentifier(term, platform, reference.text)
    if (id && !identifiers.has(id.term.toLowerCase())) identifiers.set(id.term.toLowerCase(), id)
  }
  const topics = new Map<string, number>()
  const isPlatform = namesPlatform(platform)
  for (const raw of tokens([reference.text, ...glossary].join('\n'))) {
    if (!topicWord(raw) || GENERIC_WORDS.has(raw.toLowerCase()) || isPlatform(raw)) continue
    const key = topicKey(raw)
    topics.set(key, (topics.get(key) ?? 0) + 1)
  }
  return { identifiers: [...identifiers.values()], topics, platform }
}

/** The identifiers the exchange names outside a negation: the vocabulary's, plus any it names
 *  by shape alone. Empty means no past meeting can be relevant. */
export function exchangeIdentifiers(
  vocab: PastMeetingVocabulary,
  exchange: string,
): DocIdentifier[] {
  const known = new Set(vocab.identifiers.map((id) => id.term.toLowerCase()))
  const shaped = shapedIdentifiers(exchange, vocab.platform).filter(
    (id) => !known.has(id.term.toLowerCase()),
  )
  return namedIdentifiers([...vocab.identifiers, ...shaped], exchange)
}

/** The gate: a candidate passes only when its text names one of the exchange's identifiers. */
export function sharesIdentifier(named: readonly DocIdentifier[], candidateText: string): boolean {
  return named.some((id) => id.pattern.test(candidateText))
}

const WARM_SLICE_MS = 8

/** Compiles every identifier pattern (V8 compiles a regexp on its first two runs, ~1 ms each, ~330
 *  ms for a big reference doc) in short slices that yield to the event loop, so the first request
 *  after Start does not pay for it on the main thread. `stale` ends it early (a new meeting). */
export async function warmIdentifierPatterns(
  vocab: PastMeetingVocabulary,
  stale: () => boolean,
): Promise<void> {
  let sliceStart = performance.now()
  for (const id of vocab.identifiers) {
    id.pattern.test('')
    id.pattern.test('')
    if (performance.now() - sliceStart < WARM_SLICE_MS) continue
    await new Promise<void>((resolve) => setImmediate(resolve))
    if (stale()) return
    sliceStart = performance.now()
  }
}
