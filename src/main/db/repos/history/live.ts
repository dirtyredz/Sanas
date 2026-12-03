import type { Database, Statement } from 'better-sqlite3'
import type { FtsMatch } from '../../fts-query'
import { ELIGIBLE_MEETING_SQL } from '../job/eligible-meeting'

/** Bounded, lightweight projections of past same-job history. Ranking and shaping live in
 * services/history/live; these take a connection so the read-only worker can run them too. */
export interface HistoryHit {
  meetingId: number
  title: string
  date: string
  text: string
  /** Segment start in ms; null for summary hits. */
  time: number | null
}
const SCOPE = `m.job_id=? AND m.id<>? AND ${ELIGIBLE_MEETING_SQL}`
const LIMIT = 6

// Every live query runs inside a 10/25 ms budget: compile each statement once per connection.
const statements = new WeakMap<Database, Map<string, Statement>>()
function prepared(db: Database, sql: string): Statement {
  let byConnection = statements.get(db)
  if (!byConnection) statements.set(db, (byConnection = new Map()))
  let statement = byConnection.get(sql)
  if (!statement) byConnection.set(sql, (statement = db.prepare(sql)))
  return statement
}

const TRANSCRIPT_SQL = `SELECT m.id AS meetingId,substr(m.title,1,120) AS title,m.started_at AS date,s.t_start_ms AS time,
    substr(s.text,1,1800) AS text FROM segments_fts f
    JOIN segments s ON s.id=f.rowid JOIN meetings m ON m.id=s.meeting_id JOIN jobs j ON j.id=m.job_id
    WHERE segments_fts MATCH ? AND ${SCOPE} ORDER BY bm25(segments_fts),m.id,s.t_start_ms,s.id LIMIT ?`
export function transcriptHits(
  db: Database,
  jobId: number,
  currentId: number,
  match: FtsMatch,
  limit = LIMIT,
): HistoryHit[] {
  return prepared(db, TRANSCRIPT_SQL).all(match, jobId, currentId, limit) as HistoryHit[]
}
const SUMMARY_SQL = `SELECT m.id AS meetingId,substr(m.title,1,120) AS title,m.started_at AS date,NULL AS time,
    snippet(summaries_fts,-1,'','','…',64) AS text FROM summaries_fts f
    JOIN meetings m ON m.id=f.rowid JOIN jobs j ON j.id=m.job_id
    WHERE summaries_fts MATCH ? AND ${SCOPE} ORDER BY bm25(summaries_fts),m.id LIMIT ?`
export function summaryHits(
  db: Database,
  jobId: number,
  currentId: number,
  match: FtsMatch,
  limit = LIMIT,
): HistoryHit[] {
  return prepared(db, SUMMARY_SQL).all(match, jobId, currentId, limit) as HistoryHit[]
}
const COUNT_MATCH_SQL = `SELECT count(*) AS n FROM segments_fts f JOIN segments s ON s.id=f.rowid JOIN meetings m ON m.id=s.meeting_id JOIN jobs j ON j.id=m.job_id WHERE segments_fts MATCH ? AND ${SCOPE}`
const COUNT_ALL_SQL = `SELECT count(*) AS n FROM segments s JOIN meetings m ON m.id=s.meeting_id JOIN jobs j ON j.id=m.job_id WHERE ${SCOPE}`
/** How many past same-job segments match (`null`: all of them), for weighing search terms. */
export function segmentCount(
  db: Database,
  jobId: number,
  currentId: number,
  match: FtsMatch | null,
): number {
  const row = match
    ? prepared(db, COUNT_MATCH_SQL).get(match, jobId, currentId)
    : prepared(db, COUNT_ALL_SQL).get(jobId, currentId)
  return (row as { n: number }).n
}
const HISTORY_VERSION_SQL = `SELECT count(*)||':'||ifnull(max(m.ended_at),'')||':'||total(m.id) AS v
    FROM meetings m JOIN jobs j ON j.id=m.job_id WHERE ${SCOPE}`
/** Changes when a past same-job meeting becomes eligible or leaves the scope (ended, deleted,
 *  moved, marked practice): the key for cached segment counts. */
export function historyVersion(db: Database, jobId: number, currentId: number): string {
  return (prepared(db, HISTORY_VERSION_SQL).get(jobId, currentId) as { v: string }).v
}
const NEIGHBOUR_SQL = `SELECT substr(text,1,500) AS text FROM segments WHERE meeting_id=? AND t_start_ms BETWEEN ? AND ? AND t_start_ms<>? ORDER BY abs(t_start_ms-?),t_start_ms,id LIMIT 2`
/** Temporal adjacency survives merges, unlike segment ID adjacency. Nearest first. */
export function neighbourSegments(db: Database, meetingId: number, time: number): string[] {
  return (
    prepared(db, NEIGHBOUR_SQL).all(meetingId, time - 10_000, time + 10_000, time, time) as {
      text: string
    }[]
  ).map((n) => n.text)
}
