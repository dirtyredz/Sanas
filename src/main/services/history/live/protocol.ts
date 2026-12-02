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
/** Sent once per meeting before any query: the worker compiles the job's identifier patterns
 *  and runs one search so the first real request does not pay for cold code and pages. */
export interface WarmUp {
  warm: true
  jobId: number
  meetingId: number
  identifiers: DocIdentifier[]
  /** The job's most used subject words, counted ahead of time. */
  subject: SubjectTerm[]
}
export interface RetrievalReply {
  id: number
  text: string
  snippets: number
  queryMs: number
}
export interface FrozenEvidence {
  status: 'hit' | 'miss' | 'timeout' | 'failed' | 'cancelled' | 'skipped'
  waitMs: number
  schedulingMs: number
  queryMs: number
  snippets: number
  chars: number
}
