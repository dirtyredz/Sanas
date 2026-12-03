import { afterEach, expect, it, vi } from 'vitest'
import { sqliteTestDatabase } from '../../../db/testing/sqlite-test-database'
import { runMigrations } from '../../../db/migrations'
import { shapedIdentifiers } from '../../assistant/relevance/doc-identifiers'
import { pastMeetingVocabulary } from '../../assistant/relevance/past-meeting-gate'
import { indexReferenceDoc } from '../../assistant/relevance/reference-gate'
import { liveHits } from './hits'
import { renderLiveHits } from './excerpts'
import { liveRetrieval } from './policy'
import { freezeEvidence } from './session'

afterEach(() => vi.useRealTimers())

const DOC = [
  'The AS9 writeback service sends a bearer token; authentication uses Basic Auth credentials.',
  'Each request carries a timestamp; timestamp drift over 7200 seconds rejects the request.',
  'Authentication failures return 401. The caller retries with fresh credentials.',
].join('\n')
const vocab = pastMeetingVocabulary(indexReferenceDoc(DOC), ['Apigee', 'timestamp'], ['Acme'])
/** The retrieval a test exchange would send, for a job with no doc beyond its glossary. */
const query = (text: string): [string[][], ReturnType<typeof shapedIdentifiers>] => {
  const r = liveRetrieval(pastMeetingVocabulary(indexReferenceDoc(''), [], []), text, text)
  return r ? [r.search, r.identifiers] : [[], []]
}

it('searches summary-only facts, scopes current ownership and maintains triggers', () => {
  const { db, sqlite } = sqliteTestDatabase()
  try {
    runMigrations(db)
    const orion = 'Orion_v2 ledger rollout'
    const borealis = 'Borealis_v3 ledger rollout'
    db.exec(`INSERT INTO jobs(id,name) VALUES(1,'Unsorted'),(2,'Acme'),(3,'Other');
    INSERT INTO meetings(id,job_id,title,ended_at,summary,practice) VALUES
    (1,2,'Past','now','${orion} 42',0),(2,2,'Current','now','${orion} current',0),(3,3,'Other','now','${orion} wrong',0),
    (4,2,'Live',NULL,'${orion} live',0),(5,2,'Practice','now','${orion} practice',1),(6,1,'Bucket','now','${orion} bucket',0);`)
    expect(liveHits(db, 2, 2, ...query(orion)).map((h) => h.meetingId)).toEqual([1])
    db.exec(`UPDATE meetings SET summary='${borealis}' WHERE id=1`)
    expect(liveHits(db, 2, 2, ...query(orion))).toEqual([])
    expect(liveHits(db, 2, 2, ...query(borealis))).toHaveLength(1)
    db.exec('UPDATE meetings SET job_id=3 WHERE id=1')
    expect(liveHits(db, 2, 2, ...query(borealis))).toEqual([])
    expect(() => liveHits(db, 2, 2, [['" OR * ( :']], shapedIdentifiers('x_1'))).not.toThrow()
    db.exec('DELETE FROM meetings WHERE id=1')
    expect(liveHits(db, 3, 2, ...query(borealis))).toEqual([])
  } finally {
    sqlite.close()
  }
})
it('finds spoken forms and keeps only hits that share an identifier with the exchange', () => {
  const { db, sqlite } = sqliteTestDatabase()
  try {
    runMigrations(db)
    db.exec(`INSERT INTO jobs(id,name) VALUES(2,'Acme');
    INSERT INTO meetings(id,job_id,title,started_at,ended_at,practice) VALUES
    (1,2,'Auth','2026-10-01','now',0),(3,2,'Drift','2026-10-02','now',0),(2,2,'Current','2026-11-01','now',0);
    INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES
    (1,0,1000,1,'so the a s nine service sends the bearer token'),
    (1,60000,61000,1,'the bearer token expires hourly anyway'),
    (3,0,1000,1,'drift past seventy two hundred seconds is rejected');`)
    const r = liveRetrieval(
      vocab,
      'how does AS9 send the bearer token',
      'how does AS9 send the bearer token',
    )!
    const hits = liveHits(db, 2, 2, r.search, r.identifiers, r.subject)
    // the token-only segment shares words, not the identifier: it stays out
    expect(hits.map((h) => [h.meetingId, h.time])).toEqual([[1, 0]])
    const drift = liveRetrieval(vocab, 'what about the 7,200 limit', 'what about the 7,200 limit')!
    expect(liveHits(db, 2, 2, drift.search, drift.identifiers).map((h) => h.meetingId)).toEqual([3])
  } finally {
    sqlite.close()
  }
})
it('ranks passages by the rarest subject word they share, not by the most words', () => {
  const { db, sqlite } = sqliteTestDatabase()
  try {
    runMigrations(db)
    db.exec(`INSERT INTO jobs(id,name) VALUES(2,'Acme');
    INSERT INTO meetings(id,job_id,title,started_at,ended_at,practice) VALUES
    (1,2,'Tables','2026-10-01','now',0),(3,2,'Stamps','2026-10-02','now',0),(4,2,'Chatter','2026-10-03','now',0),
    (2,2,'Current','2026-11-01','now',0);
    INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES
    (1,0,1000,1,'the AS9 table'),
    (3,0,1000,1,'when AS9 disagrees the stale write comes back as a time stamp conflict and is retried'),
    (4,0,1000,1,'this table'),(4,60000,61000,1,'that table'),(4,120000,121000,1,'one more table');`)
    const tableDoc = pastMeetingVocabulary(
      indexReferenceDoc(`${DOC}
The table keeps rows.`),
      [],
      [],
    )
    const own = 'the AS9 table holds time stamps, so check the table time stamps'
    const r = liveRetrieval(tableDoc, own, own)!
    expect(r.subject.map((t) => t.said)).toEqual([2, 2])
    const hits = liveHits(db, 2, 2, r.search, r.identifiers, r.subject)
    expect(hits[0].meetingId).toBe(3)
    // without subject words the identifier alone ranks: the short table row comes first
    expect(liveHits(db, 2, 2, r.search, r.identifiers)[0].meetingId).toBe(1)
  } finally {
    sqlite.close()
  }
})
it('strictly caps labels and oversized evidence including framing', () => {
  const text = renderLiveHits(
    Array.from({ length: 3 }, (_, meetingId) => ({
      meetingId,
      title: 'T'.repeat(9000),
      date: '2026-11-01',
      text: 'x'.repeat(9000),
      time: null,
      kind: 'generated summary' as const,
    })),
  )
  expect(text.length).toBeLessThanOrEqual(2400)
  expect(text).toContain('generated summary')
})
it.each([10, 25])('freezes at %i ms and ignores late results', async (budget) => {
  vi.useFakeTimers()
  let resolve!: (r: { id: number; text: string; snippets: number; queryMs: number }) => void
  const report = vi.fn()
  const h = freezeEvidence(
    () =>
      new Promise((r) => {
        resolve = r
      }),
    budget,
    undefined,
    report,
    Date.now,
  )
  await vi.advanceTimersByTimeAsync(budget)
  expect(await h.ready).toBe('')
  resolve({ id: 1, text: 'late', snippets: 1, queryMs: 30 })
  await Promise.resolve()
  expect(report).toHaveBeenCalledTimes(1)
  expect(report.mock.calls[0][0]).toMatchObject({ status: 'timeout', waitMs: budget })
})
it('handles success, cancellation and worker failure without leaking evidence to diagnostics', async () => {
  const report = vi.fn()
  const h = freezeEvidence(
    async () => ({ id: 1, text: 'private', snippets: 1, queryMs: 1 }),
    10,
    undefined,
    report,
  )
  expect(await h.ready).toBe('private')
  expect(JSON.stringify(report.mock.calls)).not.toContain('private')
  const c = freezeEvidence(() => new Promise(() => {}), 25)
  c.cancel()
  expect(await c.ready).toBe('')
  expect(
    await freezeEvidence(async () => {
      throw new Error('worker')
    }, 10).ready,
  ).toBe('')
})
