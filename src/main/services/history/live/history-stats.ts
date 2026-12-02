import type { Database } from 'better-sqlite3'
import { historyVersion, segmentCount } from '../../../db/repos/history/live'
import { liveMatch } from '../../../db/repos/history/live-match'

// Segment counts for weighing subject words (subject.ts), cached per connection and job scope
// (docs/plans/past-meeting-gate-fix.md): a count scans every matching segment, and a meeting
// asks the same words again and again. The cache drops when the job's eligible history changes
// (historyVersion); an edit to an ended meeting's segment text keeps the old counts until then,
// which only shifts ranking weights, never the gate.

interface ScopeStats {
  version: string
  total: number
  used: Map<string, number>
}

const byConnection = new WeakMap<Database, Map<string, ScopeStats>>()

/** The job's cached counts for a request scoped to `currentId`, refreshed when history changed. */
export function historyStats(db: Database, jobId: number, currentId: number): HistoryStats {
  let scopes = byConnection.get(db)
  if (!scopes) byConnection.set(db, (scopes = new Map()))
  const key = `${jobId}:${currentId}`
  const version = historyVersion(db, jobId, currentId)
  let stats = scopes.get(key)
  if (stats?.version !== version) {
    stats = { version, total: segmentCount(db, jobId, currentId, null), used: new Map() }
    scopes.set(key, stats)
  }
  const scope = stats
  return {
    total: scope.total,
    used(forms) {
      const k = forms.join('\u0000')
      let n = scope.used.get(k)
      if (n === undefined) {
        const match = liveMatch([forms])
        n = match ? segmentCount(db, jobId, currentId, match) : 0
        scope.used.set(k, n)
      }
      return n
    },
  }
}

export interface HistoryStats {
  /** Past same-job segments in scope. */
  total: number
  /** Past same-job segments naming any of the forms. */
  used(forms: readonly string[]): number
}
