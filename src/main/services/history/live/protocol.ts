import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import type { SubjectTerm } from './policy'

export interface RetrievalQuery {
  id: number
  jobId: number
  meetingId: number
  /** Identifier search groups: alternatives of one term each (policy.ts `liveRetrieval`). */
  search: string[][]
  /** The exchange's subject words, weighed against the job's history in the worker. */
  subject: SubjectTerm[]
  /** The identifiers the exchange names: a hit must share one (structured clone keeps RegExp). */
  identifiers: DocIdentifier[]
}
/** Sent once per meeting before any query: the worker runs one search, then compiles the job's
 *  identifier patterns and counts its subject words in small steps (worker.ts), so new requests
 *  do not pay for cold code, pages, patterns or counts. */
export interface WarmUp {
  warm: true
  jobId: number
  meetingId: number
  identifiers: DocIdentifier[]
  /** The job's subject words, most used first (policy.ts `warmSubject`). */
  subject: SubjectTerm[]
}
export interface RetrievalReply {
  id: number
  text: string
  snippets: number
  queryMs: number
  /** The job's eligible history when the query ran (db/repos/history/live.ts `historyVersion`):
   *  a change empties the meeting's evidence cache (live-evidence.ts). Absent when the query
   *  failed, so the empty reply is never cached. */
  version?: string
}
export interface FrozenEvidence {
  status: 'hit' | 'miss' | 'timeout' | 'failed' | 'cancelled' | 'skipped'
  waitMs: number
  schedulingMs: number
  queryMs: number
  snippets: number
  chars: number
}
