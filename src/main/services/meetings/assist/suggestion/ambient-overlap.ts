import { suggestionPlainText } from '@shared/suggestion/filler-marker'
import { looksLikeResponseCandidate } from '../../../assistant/classifier/triggers'
import { terms } from '../../../assistant/coach/coverage/catalog'
import { headlineOf } from '../../../assistant/contracts/compact-contract'
import type { CompletedTurn } from '../../../turns/types'
import type { AssistSnapshot } from './suggestion-requests'

export const CANDIDATE_LIFETIME_MS = 6_000
export const AFTER_TOLERANCE_MS = 250
export const USER_RESPONSE_MIN_WORDS = 3

function pointTerms(text: string): string[] {
  return [...new Set(terms(text).map((t) => t.replace(/([b-df-hj-np-tv-z])\1ing$/, '$1')))]
}

export function acceptAmbient(
  snap: Pick<AssistSnapshot, 'atMs' | 'window'>,
  text: string,
  complete: boolean,
  turn?: Pick<CompletedTurn, 'endMs' | 'speaker' | 'completedAt'>,
  now = 0,
): boolean | 'hold' {
  const speech: string[] = []
  for (const line of snap.window) {
    if (line.tEndMs === undefined || line.tEndMs > snap.atMs) continue
    if (
      turn &&
      now - turn.completedAt > CANDIDATE_LIFETIME_MS &&
      line.tEndMs > turn.endMs + AFTER_TOLERANCE_MS &&
      line.text.trim().split(/\s+/).length >= USER_RESPONSE_MIN_WORDS &&
      (line.isUser ||
        (line.speaker >= 0 &&
          (line.speaker !== turn.speaker ||
            // A final that began inside the turn may only be repeating the original ask.
            ((line.tStartMs ?? 0) >= turn.endMs - AFTER_TOLERANCE_MS &&
              looksLikeResponseCandidate(line.text)))))
    )
      return false
    if (line.isUser && snap.atMs - line.tEndMs <= 30_000 && line.text.trim()) speech.push(line.text)
  }
  if (!speech.length) return true
  if (!complete && !text.trimStart().includes('\n')) return 'hold'
  const spoken = new Set(pointTerms(speech.join(' ')))
  const headline = headlineOf(suggestionPlainText({ text }))
  const shared = (words: string[]): number => words.filter((t) => spoken.has(t)).length
  const all = pointTerms(headline)
  if (shared(all) >= Math.max(3, all.length * 0.6)) return false
  // A labelled opening can repeat the point even when a second clause adds detail.
  const opening = headline.match(/^[^\s:]{1,20}:\s+([^,]+),/)
  if (!opening) return true
  const first = pointTerms(opening[1])
  return first.length !== 3 || shared(first) < 2
}
