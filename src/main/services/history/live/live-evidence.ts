import type { LiveRetrieval } from './policy'
import type { FrozenEvidence, RetrievalQuery, RetrievalReply } from './protocol'
import { freezeEvidence, type FrozenEvidenceHandle } from './session'

// One meeting's past-meeting evidence (docs/plans/past-meeting-gate-fix.md, amendment 3). As
// finals arrive, the queries the next requests would make run in the worker in the background,
// one at a time, and their replies are kept by query signature: a request whose query was
// already answered gets that reply at once instead of a worker round trip inside its 10/25 ms
// budget. A request whose query is in flight joins it; any other request's query waits for the
// one in flight and holds back speculation until it is answered. A reply is a function of the
// full query and the job's history, so it only ever reaches a request making the same query;
// the cache belongs to one meeting scope, is small, ages out, empties on `clear` (a new identity)
// and when the worker reports changed history.

export interface EvidenceWorker {
  query(q: Omit<RetrievalQuery, 'id'>): Promise<RetrievalReply | null>
}
/** How a request got its evidence: a cached reply, a query already in flight, or its own query. */
export type EvidencePath = 'cache' | 'joined' | 'query'

const MAX_ENTRIES = 16
/** Bounds how long evidence can outlive a history change the worker has not reported yet. */
const MAX_AGE_MS = 30_000

interface Flight {
  key: string
  generation: number
  reply: Promise<RetrievalReply | null>
}

export class LiveEvidence {
  private readonly cache = new Map<string, { reply: RetrievalReply; at: number }>()
  private inflight: Flight | null = null
  /** Requests whose own query is waiting or in flight: speculation waits for them. */
  private requests = 0
  private wanted: (() => LiveRetrieval[]) | null = null
  private queue: { key: string; retrieval: LiveRetrieval }[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private generation = 0
  private version: string | undefined

  constructor(
    private readonly scope: { jobId: number; meetingId: number },
    private readonly worker: EvidenceWorker,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  /** Evidence for one request, frozen at `budget` ms exactly as `freezeEvidence`. */
  request(
    retrieval: LiveRetrieval,
    budget: number,
    signal?: AbortSignal,
    report: (e: FrozenEvidence, path: EvidencePath) => void = () => {},
  ): FrozenEvidenceHandle {
    const key = this.signature(retrieval)
    const cached = this.cached(key)
    const flight = this.inflight?.key === key && this.inflight.generation === this.generation
    const path: EvidencePath = cached ? 'cache' : flight ? 'joined' : 'query'
    const joined = this.inflight?.reply
    return freezeEvidence(
      () =>
        cached
          ? Promise.resolve(cached)
          : path === 'joined'
            ? joined!
            : this.run(key, retrieval, true),
      budget,
      signal,
      (e) => report(e, path),
      this.clock,
    )
  }

  /** The texts' queries to run ahead of the requests: `next` is read once, after the current
   *  burst of finals, and replaces any queries not yet started. */
  speculate(next: () => LiveRetrieval[]): void {
    this.wanted = next
    this.timer ??= setTimeout(() => {
      this.timer = undefined
      const wanted = this.wanted
      this.wanted = null
      try {
        this.queue = (wanted?.() ?? []).map((retrieval) => ({
          key: this.signature(retrieval),
          retrieval,
        }))
      } catch {
        this.queue = []
      }
      this.pump()
    }, 0)
  }

  /** Drops every cached reply and pending speculation; a reply still in flight is not kept. */
  clear(): void {
    this.generation++
    this.cache.clear()
    this.queue = []
    this.wanted = null
    clearTimeout(this.timer)
    this.timer = undefined
  }

  private signature(r: LiveRetrieval): string {
    return JSON.stringify([
      this.scope.jobId,
      this.scope.meetingId,
      r.search,
      r.subject.map((t) => [t.forms, t.said]),
      r.identifiers.map((id) => `${id.pattern.flags}/${id.pattern.source}`),
    ])
  }

  private cached(key: string): RetrievalReply | undefined {
    const entry = this.cache.get(key)
    if (!entry) return undefined
    this.cache.delete(key)
    if (this.clock() - entry.at > MAX_AGE_MS) return undefined
    this.cache.set(key, entry) // most recently used last
    return entry.reply
  }

  private store(key: string, reply: RetrievalReply): void {
    if (reply.version === undefined) return
    if (reply.version !== this.version) {
      this.cache.clear()
      this.version = reply.version
    }
    this.cache.delete(key)
    this.cache.set(key, { reply, at: this.clock() })
    if (this.cache.size > MAX_ENTRIES) this.cache.delete(this.cache.keys().next().value!)
  }

  private run(
    key: string,
    retrieval: LiveRetrieval,
    request: boolean,
  ): Promise<RetrievalReply | null> {
    const generation = this.generation
    const before = this.inflight?.reply
    const send = (): Promise<RetrievalReply | null> =>
      this.worker.query({ ...this.scope, ...retrieval }).catch(() => null)
    const reply = (before ? before.then(send) : send()).then((r) => {
      if (r && generation === this.generation) this.store(key, r)
      return r
    })
    const flight: Flight = { key, generation, reply }
    this.inflight = flight
    if (request) this.requests++
    void reply.then(() => {
      if (this.inflight === flight) this.inflight = null
      if (request) this.requests--
      this.pump()
    })
    return reply
  }

  private pump(): void {
    if (this.inflight || this.requests) return
    while (this.queue.length) {
      const { key, retrieval } = this.queue.shift()!
      if (this.cached(key)) continue
      void this.run(key, retrieval, false)
      return
    }
  }
}
