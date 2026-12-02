import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'

export interface RetrievalQuery {
  id: number
  jobId: number
  meetingId: number
  /** Search groups: alternatives of one term each (policy.ts `liveRetrieval`). */
  search: string[][]
  /** The identifiers the exchange names: a hit must share one (structured clone keeps RegExp). */
  identifiers: DocIdentifier[]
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
