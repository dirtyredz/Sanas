import { parentPort, workerData } from 'node:worker_threads'
import { openReadOnlyConnection } from '../../../db/read-only'
import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
import { historyVersion } from '../../../db/repos/history/live'
import { historyStats } from './history-stats'
import { liveHits } from './hits'
import { renderLiveHits } from './excerpts'
import type { RetrievalQuery, RetrievalReply, WarmUp } from './protocol'

const db = openReadOnlyConnection(workerData.path as string)
// A structured-cloned RegExp is a new, uncompiled object on every request; compiling the Unicode
// identifier patterns again each time cost more than the query. One compiled copy per pattern,
// reset at each meeting's warm-up so it stays bounded.
const patterns = new Map<string, RegExp>()
function compiled(ids: readonly DocIdentifier[]): DocIdentifier[] {
  return ids.map((id) => {
    const key = `${id.pattern.flags}/${id.pattern.source}`
    const known = patterns.get(key)
    if (known) return { ...id, pattern: known }
    id.pattern.test('')
    patterns.set(key, id.pattern)
    return id
  })
}

// A job's identifiers take ~1 ms each to compile and its subject words ~0.5 ms each to count
// (hundreds of each: a third of a second or more), so the warm-up runs one search, then
// compiles and counts a couple at a time, yielding between steps: a query arriving meanwhile
// waits for one step, not the whole warm-up, and does whatever is still missing itself.
const WARM_STEP = 2
const WARM_SEARCH_SUBJECT = 8
let warming = 0

function warm(w: WarmUp): void {
  const run = ++warming
  patterns.clear()
  const first = compiled(w.identifiers.slice(0, 2))
  const search = first.map((id) => (id.forms.length ? id.forms : [id.term.toLowerCase()]))
  const subject = w.subject.slice(0, WARM_SEARCH_SUBJECT)
  db.transaction(() => liveHits(db, w.jobId, w.meetingId, search, first, subject))()
  const stats = historyStats(db, w.jobId, w.meetingId)
  const steps = [
    ...chunks(w.identifiers.slice(2)).map((ids) => () => void compiled(ids)),
    ...chunks(w.subject.slice(WARM_SEARCH_SUBJECT)).map(
      (terms) => () => terms.forEach((t) => stats.used(t.forms)),
    ),
  ]
  const next = (at: number): void => {
    if (run !== warming || at >= steps.length) return
    try {
      steps[at]()
    } catch {
      return // the rest stays cold; queries do it themselves
    }
    setImmediate(() => next(at + 1))
  }
  setImmediate(() => next(0))
}
function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += WARM_STEP) out.push(items.slice(i, i + WARM_STEP))
  return out
}

parentPort!.postMessage({ ready: true })
parentPort!.on('message', (q: RetrievalQuery | WarmUp) => {
  if ('warm' in q) {
    try {
      warm(q)
    } catch {
      /* a failed warm-up only leaves the first query cold */
    }
    return
  }
  const start = performance.now()
  try {
    const [hits, version] = db.transaction(
      () =>
        [
          liveHits(db, q.jobId, q.meetingId, q.search, compiled(q.identifiers), q.subject),
          historyVersion(db, q.jobId, q.meetingId),
        ] as const,
    )()
    parentPort!.postMessage({
      id: q.id,
      text: renderLiveHits(hits),
      snippets: hits.length,
      queryMs: performance.now() - start,
      version,
    } satisfies RetrievalReply)
  } catch {
    parentPort!.postMessage({
      id: q.id,
      text: '',
      snippets: 0,
      queryMs: performance.now() - start,
    } satisfies RetrievalReply)
  }
})
