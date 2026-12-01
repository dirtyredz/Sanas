export interface RetrievalQuery {
  id: number
  jobId: number
  meetingId: number
  query: string
  /** The exchange the relevance gate reads (the request text plus the last finals); defaults
   *  to `query`, which is the search text built from it. */
  exchange?: string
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
