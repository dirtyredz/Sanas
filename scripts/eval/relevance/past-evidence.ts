// Past-meeting retrieval for the relevance replay (docs/plans/past-meeting-gate-fix.md), across
// tree generations. A tree exporting `liveRetrieval` (the shared-identifier gate) builds the
// job's vocabulary once per meeting and retrieves for automatic, Answer now, typed and Next point
// requests, as LiveSession does; older trees keep their first-token `liveQuery` and retrieve for
// automatic and Answer now only. Either way the row records what was actually pulled.

type Mod = Record<string, any>

/** One past-meeting passage that reached the prompt. */
export interface PastHit {
  meetingId: number
  kind: string
  /** Segment start in ms; null for a summary snippet. */
  time: number | null
  text: string
}

/** What one request searched and pulled. */
export interface PastRetrieval {
  own: string
  exchange: string
  /** The search groups (null: the tree's policy sent no query). */
  search: string[][] | string | null
  hits: PastHit[]
}

export interface PastEvidenceModules {
  policy: Mod
  hits: Mod
  excerpts: Mod
  /** null on trees before the past-meeting gate. */
  gate: Mod | null
}

/** Per meeting: retrieves for one request's own text and returns the rendered evidence block
 *  plus the record. */
export type PastEvidence = (
  own: string,
  automatic: boolean,
) => {
  rendered: string
  record: PastRetrieval
}

/** Whether this tree retrieves for typed and Next point requests too. */
export const retrievesAllLanes = (m: PastEvidenceModules): boolean => 'liveRetrieval' in m.policy

export function pastEvidence(
  m: PastEvidenceModules,
  ctx: {
    db: unknown
    jobId: number
    meetingId: number
    /** The frozen reference index (null: the tree predates it). */
    reference: unknown
    glossary: string[]
    platform: string[]
    /** The exchange the request sees: its own text plus the last finals. */
    exchangeOf: (own: string) => string
  },
): PastEvidence {
  const vocab =
    retrievesAllLanes(m) && m.gate
      ? m.gate.pastMeetingVocabulary(
          ctx.reference ?? { text: '', identifiers: [] },
          ctx.glossary,
          ctx.platform,
        )
      : null
  return (own, automatic) => {
    const exchange = ctx.exchangeOf(own)
    let search: PastRetrieval['search'] = null
    let hits: PastHit[] = []
    if (vocab) {
      const r = m.policy.liveRetrieval(vocab, own, exchange)
      if (r) {
        search = r.search
        hits = m.hits.liveHits(ctx.db, ctx.jobId, ctx.meetingId, r.search, r.identifiers, r.subject)
      }
    } else {
      const q = m.policy.liveQuery(own, automatic, ctx.glossary)
      if (q) {
        search = q
        hits = m.hits.liveHits(ctx.db, ctx.jobId, ctx.meetingId, q, exchange)
      }
    }
    return {
      rendered: m.excerpts.renderLiveHits(hits),
      record: {
        own,
        exchange,
        search,
        hits: hits.map((h) => ({
          meetingId: h.meetingId,
          kind: h.kind,
          time: h.time,
          text: h.text,
        })),
      },
    }
  }
}
