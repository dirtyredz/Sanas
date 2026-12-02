import type { Database } from 'better-sqlite3'
import {
  neighbourSegments,
  summaryHits,
  transcriptHits,
  type HistoryHit,
} from '../../../db/repos/history/live'
import { liveMatch } from '../../../db/repos/history/live-match'
import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import { sharesIdentifier } from '../../assistant/relevance/past-meeting-gate'

/** Prompt-facing evidence: the kind label is what the model reads. */
export interface LiveHit extends HistoryHit {
  kind: 'transcript' | 'generated summary'
}
const MAX_HITS = 3

/** Interleaves the independently ranked transcript and summary indexes for the `search` groups
 * (policy.ts), drops duplicates (same meeting + kind, or text already contained) and expands
 * transcript hits with nearby segments. A hit reaches the prompt only when its text, neighbours
 * included, names one of the exchange's `identifiers` (past-meeting-gate.ts). Callers choose the
 * connection so the worker can run it read-only. */
export function liveHits(
  db: Database,
  jobId: number,
  currentId: number,
  search: readonly (readonly string[])[],
  identifiers: readonly DocIdentifier[],
): LiveHit[] {
  const match = liveMatch(search)
  if (!match || !identifiers.length) return []
  const transcript = transcriptHits(db, jobId, currentId, match).map((h): LiveHit => ({
    ...h,
    kind: 'transcript',
  }))
  const summaries = summaryHits(db, jobId, currentId, match).map((h): LiveHit => ({
    ...h,
    kind: 'generated summary',
  }))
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
