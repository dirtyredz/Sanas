import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import { gateTerms, maskNegated, tokens } from '../../assistant/relevance/lexical-gate'
import {
  exchangeIdentifiers,
  topicKey,
  topicWord,
  type PastMeetingVocabulary,
} from '../../assistant/relevance/past-meeting-gate'
import { textWords, usesForm } from './subject-match'

// What one request searches past meetings for (docs/plans/past-meeting-gate-fix.md): nothing
// unless the exchange names an identifier (one named only in the trailing finals counts when said
// near a subject word of the request, `sameSubject`); then at most two identifiers (those the
// request itself names first: a job names its platform identifiers in every meeting, so more would
// crowd out the subject) and the exchange's subject words, which the worker weighs against the
// job's history (subject.ts).

/** One subject word with its spoken and prefix-family alternatives, and how often the exchange
 *  says it. */
export interface SubjectTerm {
  forms: string[]
  said: number
}

/** Identifier search groups (alternatives of one term), the subject words, and the identifiers
 *  the gate requires. */
export interface LiveRetrieval {
  search: string[][]
  subject: SubjectTerm[]
  identifiers: DocIdentifier[]
}

const MAX_IDENTIFIER_GROUPS = 2
const MAX_SUBJECT_TERMS = 8
const MAX_FAMILY = 3
const NEAR_WORDS = 10

/** Doc words sharing a 4+ letter prefix with the term ("auth" | "authentication"), most
 *  frequent first. */
function family(topics: ReadonlyMap<string, number>, key: string): string[] {
  return [...topics.keys()]
    .filter(
      (t) =>
        t !== key &&
        ((key.length >= 4 && t.startsWith(key)) || (t.length >= 4 && key.startsWith(t))),
    )
    .sort((a, b) => topics.get(b)! - topics.get(a)! || a.localeCompare(b))
    .slice(0, MAX_FAMILY)
}

/** The exchange's subject words: words the doc/glossary uses (a split compound joined: "time
 *  stamps" = timestamp), most often said first. With no doc and no glossary, every gate word of
 *  the exchange. */
function subjectTerms(topics: ReadonlyMap<string, number>, exchange: string): SubjectTerm[] {
  const found = new Map<string, SubjectTerm>()
  const add = (key: string, forms: () => string[]): void => {
    const seen = found.get(key)
    if (seen) seen.said++
    else found.set(key, { forms: forms(), said: 1 })
  }
  if (!topics.size) for (const t of gateTerms(exchange)) add(t, () => [t])
  const words = topics.size ? tokens(maskNegated(exchange)).map((w) => w.toLowerCase()) : []
  for (let i = 0; i < words.length; i++) {
    const [w, next] = [words[i], words[i + 1]]
    const joined = next ? topicKey(w + next) : ''
    if (joined && /^\p{L}+$/u.test(w + next) && topics.has(joined)) {
      add(joined, () => [...new Set([joined, `${w} ${topicKey(next)}`, ...family(topics, joined)])])
      i++
    } else if (topicWord(w) && topics.has(topicKey(w))) {
      const key = topicKey(w)
      add(key, () => [key, ...family(topics, key)])
    }
  }
  return [...found.values()].sort((a, b) => b.said - a.said)
}

/** For a request whose own text names no identifier: the identifiers a trailing final names
 *  within NEAR_WORDS of a subject word of the own text. A line in passing ("...that will be
 *  written back to AS nine") does not make an unrelated question about AS9; a bare "say more
 *  about that" after such a line does not pull either (the accepted cost). */
function sameSubject(
  vocab: PastMeetingVocabulary,
  own: string,
  exchange: string,
  named: DocIdentifier[],
): DocIdentifier[] {
  if (!named.length) return named
  const ownForms = subjectTerms(vocab.topics, own).map((t) => t.forms.map(textWords))
  if (!ownForms.length) return []
  const finals = (exchange.startsWith(own) ? exchange.slice(own.length) : exchange)
    .split('\n')
    .map(maskNegated)
  const nearSubject = (id: DocIdentifier, final: string): boolean => {
    const m = id.pattern.exec(final)
    if (!m) return false
    const sides = [
      textWords(final.slice(0, m.index)).slice(-NEAR_WORDS),
      textWords(final.slice(m.index + m[0].length)).slice(0, NEAR_WORDS),
    ]
    return sides.some((words) => ownForms.some((forms) => usesForm(words, forms)))
  }
  return named.filter((id) => finals.some((f) => nearSubject(id, f)))
}

/** The retrieval for a request whose own text is `own` and whose full exchange (own text plus
 *  the last finals) is `exchange`; null when the exchange names no identifier, so the worker is
 *  never asked. */
export function liveRetrieval(
  vocab: PastMeetingVocabulary,
  own: string,
  exchange: string,
): LiveRetrieval | null {
  const ownText = maskNegated(own)
  let named = exchangeIdentifiers(vocab, exchange)
  const inOwn = named.filter((id) => id.pattern.test(ownText))
  if (!inOwn.length) named = sameSubject(vocab, own, exchange, named)
  if (!named.length) return null
  const ordered = [...inOwn, ...named.filter((id) => !inOwn.includes(id))]
  const search = ordered
    .slice(0, MAX_IDENTIFIER_GROUPS)
    .map((id) => (id.forms.length ? id.forms : [id.term.toLowerCase()]))
  const covered = new Set(search.flat().flatMap((f) => f.split(' ').map(topicKey)))
  const subject = subjectTerms(vocab.topics, exchange)
    .filter(
      (t) => !covered.has(topicKey(t.forms[0])) && !named.some((id) => id.pattern.test(t.forms[0])),
    )
    .slice(0, MAX_SUBJECT_TERMS)
  return { search, subject, identifiers: named }
}

/** Every doc/glossary word as the subject term a request would send, most used first: the
 *  worker's warm-up at Start (protocol.ts `WarmUp`) counts them so new requests find their
 *  weights cached. */
export function warmSubject(vocab: PastMeetingVocabulary): SubjectTerm[] {
  return [...vocab.topics]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key]) => ({ forms: [key, ...family(vocab.topics, key)], said: 1 }))
}
