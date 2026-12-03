import type { Database } from 'better-sqlite3'
import {
  neighbourSegments,
  summaryHits,
  transcriptHits,
  type HistoryHit,
} from '../../../db/repos/history/live'
import { liveMatch, liveMatchBoth } from '../../../db/repos/history/live-match'
import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import { sharesIdentifier } from '../../assistant/relevance/past-meeting-gate'
import type { SubjectTerm } from './policy'
import { bySubject, weighSubject } from './subject'

/** Prompt-facing evidence: the kind label is what the model reads. */
export interface LiveHit extends HistoryHit {
  kind: 'transcript' | 'generated summary'
}
const MAX_HITS = 3
/** Rows read when ranking by subject words. */
const SUBJECT_POOL = 30

/** Interleaves the independently ranked transcript and summary indexes, drops duplicates (same
 * meeting + kind, or text already contained) and expands transcript hits with nearby segments.
 * A hit reaches the prompt only when its text, neighbours included, names one of the exchange's
 * `identifiers` (past-meeting-gate.ts). Callers choose the connection so the worker can run it
 * read-only.
 *
 * With subject words (policy.ts), rows must name an identifier (`search`) and a subject word:
 * both rank by the subject words they use (subject.ts `bySubject`).
 * With none, or when no row has both, rows rank by bm25 on the identifiers alone. */
export function liveHits(
  db: Database,
  jobId: number,
  currentId: number,
  search: readonly (readonly string[])[],
  identifiers: readonly DocIdentifier[],
  subjectTerms: readonly SubjectTerm[] = [],
): LiveHit[] {
  const match = liveMatch(search)
  if (!match || !identifiers.length) return []
  const subject = weighSubject(db, jobId, currentId, subjectTerms)
  const both = liveMatchBoth(
    search,
    subject.map((t) => t.forms),
  )
  const byWeight = both
    ? bySubject(subject, transcriptHits(db, jobId, currentId, both, SUBJECT_POOL))
    : []
  const bySummary = both
    ? bySubject(subject, summaryHits(db, jobId, currentId, both, SUBJECT_POOL))
    : []
  const transcript = (byWeight.length ? byWeight : transcriptHits(db, jobId, currentId, match)).map(
    (h): LiveHit => ({ ...h, kind: 'transcript' }),
  )
  const summaries = (bySummary.length ? bySummary : summaryHits(db, jobId, currentId, match)).map(
    (h): LiveHit => ({ ...h, kind: 'generated summary' }),
  )
  const results: LiveHit[] = []
  for (let i = 0; i < Math.max(transcript.length, summaries.length); i++)
    for (const hit of [transcript[i], summaries[i]]) {
      if (
        !hit ||
        results.some(
          (h) =>
            h.meetingId === hit.meetingId && (h.kind === hit.kind || h.text.includes(hit.text)),
        )
      )
        continue
      if (hit.time !== null) {
        // Keep the match first, neighbours after it.
        const neighbours = neighbourSegments(db, hit.meetingId, hit.time)
        if (neighbours.length) hit.text += '\nNearby transcript: ' + neighbours.join(' ')
      }
      if (!sharesIdentifier(identifiers, hit.text)) continue
      results.push(hit)
      if (results.length === MAX_HITS) return results
    }
  return results
}
