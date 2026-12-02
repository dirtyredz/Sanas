import { parentPort, workerData } from 'node:worker_threads'
import { openReadOnlyConnection } from '../../../db/read-only'
import type { DocIdentifier } from '../../assistant/relevance/doc-identifiers'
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

function warm(w: WarmUp): void {
  patterns.clear()
  const ids = compiled(w.identifiers)
  const search = ids.slice(0, 2).map((id) => (id.forms.length ? id.forms : [id.term.toLowerCase()]))
  db.transaction(() => liveHits(db, w.jobId, w.meetingId, search, ids, w.subject))()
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
    const hits = db.transaction(() =>
      liveHits(db, q.jobId, q.meetingId, q.search, compiled(q.identifiers), q.subject),
    )()
    parentPort!.postMessage({
      id: q.id,
      text: renderLiveHits(hits),
      snippets: hits.length,
      queryMs: performance.now() - start,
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
