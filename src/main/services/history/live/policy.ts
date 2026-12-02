import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import { gateTerms, maskNegated, tokens } from '../../assistant/relevance/lexical-gate'
import {
  exchangeIdentifiers,
  topicKey,
  topicWord,
  type PastMeetingVocabulary,
} from '../../assistant/relevance/past-meeting-gate'

// What one request searches past meetings for (docs/plans/past-meeting-gate-fix.md): nothing
// unless the exchange names an identifier; then the identifiers (with their spoken forms) and
// the exchange's topic words the job's own reference doc and glossary use, ranked by how often
// the doc uses them, so filler ("dive", "agree") never displaces the subject.

/** Search groups (alternatives of one term) and the identifiers the gate requires. */
export interface LiveRetrieval {
  search: string[][]
  identifiers: DocIdentifier[]
}

const MAX_GROUPS = 8
const MAX_IDENTIFIER_GROUPS = 5
const MAX_FAMILY = 3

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

/** The exchange's topic terms as search groups: words the doc/glossary uses (a split compound
 *  joined: "time stamps" = timestamp), ranked by doc frequency. With no doc and no glossary,
 *  every gate word of the exchange in order. */
function topicGroups(topics: ReadonlyMap<string, number>, exchange: string): string[][] {
  if (!topics.size) return gateTerms(exchange).map((t) => [t])
  const words = tokens(maskNegated(exchange)).map((w) => w.toLowerCase())
  const found = new Map<string, string[]>()
  const add = (key: string, spoken: string[]): void => {
    if (!found.has(key)) found.set(key, [...new Set([key, ...spoken, ...family(topics, key)])])
  }
  for (let i = 0; i < words.length; i++) {
    const [w, next] = [words[i], words[i + 1]]
    const joined = next ? topicKey(w + next) : ''
    if (joined && /^\p{L}+$/u.test(w + next) && topics.has(joined)) {
      add(joined, [`${w} ${topicKey(next)}`])
      i++
    } else if (topicWord(w) && topics.has(topicKey(w))) add(topicKey(w), [])
  }
  return [...found.entries()]
    .sort((a, b) => topics.get(b[0])! - topics.get(a[0])!)
    .map(([, group]) => group)
}

/** The retrieval for a request whose own text is `own` and whose full exchange (own text plus
 *  the last finals) is `exchange`; null when the exchange names no identifier, so the worker is
 *  never asked. Identifiers the request itself names come first. */
export function liveRetrieval(
  vocab: PastMeetingVocabulary,
  own: string,
  exchange: string,
): LiveRetrieval | null {
  const named = exchangeIdentifiers(vocab, exchange)
  if (!named.length) return null
  const ownText = maskNegated(own)
  const inOwn = named.filter((id) => id.pattern.test(ownText))
  const ordered = [...inOwn, ...named.filter((id) => !inOwn.includes(id))]
  const search = ordered
    .slice(0, MAX_IDENTIFIER_GROUPS)
    .map((id) => (id.forms.length ? id.forms : [id.term.toLowerCase()]))
  const covered = new Set(search.flat().flatMap((f) => f.split(' ').map(topicKey)))
  for (const group of topicGroups(vocab.topics, exchange)) {
    if (search.length >= MAX_GROUPS) break
    const term = group[0]
    if (!covered.has(topicKey(term)) && !named.some((id) => id.pattern.test(term)))
      search.push(group)
  }
  return { search, identifiers: named }
}
