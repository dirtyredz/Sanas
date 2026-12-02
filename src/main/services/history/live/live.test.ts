import { afterEach, describe, expect, it, vi } from 'vitest'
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
const terms = (own: string, exchange = own): string[] | undefined =>
  liveRetrieval(vocab, own, exchange)?.search.map((g) => g[0])

describe('liveRetrieval', () => {
  it.each([
    'hello',
    'how are you doing today',
    'can you tell me more about the timestamp drift',
    'I agree, let us dive into the caches',
  ])('asks nothing when the exchange names no identifier: %s', (text) =>
    expect(liveRetrieval(vocab, text, text)).toBeNull(),
  )
  it('searches the identifiers first, then doc topic words; filler never displaces them', () => {
    const own = 'I agree, so dive into how AS9 handles the bearer token auth and the caches'
    const t = terms(own)!
    expect(t[0]).toBe('as9')
    expect(t).toEqual(expect.arrayContaining(['bearer', 'token', 'auth']))
    for (const filler of ['agree', 'dive', 'caches', 'cache']) expect(t).not.toContain(filler)
  })
  it('carries spoken forms and prefix families as alternatives of one term', () => {
    const r = liveRetrieval(vocab, 'the a s nine auth part', 'the a s nine auth part')!
    expect(r.search[0]).toEqual(expect.arrayContaining(['as9', 'as nine', 'a s nine']))
    expect(r.search.find((g) => g[0] === 'auth')).toEqual(
      expect.arrayContaining(['auth', 'authentication']),
    )
  })
  it('joins split compounds and ranks topic words by doc frequency', () => {
    const t = terms('what about AS9 credentials and the time stamps')!
    expect(t.slice(1)).toEqual(['timestamp', 'credential'])
    const r = liveRetrieval(vocab, 'AS9 time stamps', 'AS9 time stamps')!
    expect(r.search[1]).toContain('time stamp')
  })
  it('puts the identifiers the request names ahead of those only in the last finals', () => {
    expect(
      terms('what about Apigee', 'what about Apigee\nearlier we said 7200')!.slice(0, 2),
    ).toEqual(['apigee', '7200'])
  })
  it('opens on an identifier the exchange names by shape alone, never on a negated one', () => {
    expect(
      liveRetrieval(vocab, 'what is ticket ABC-1234', 'what is ticket ABC-1234'),
    ).not.toBeNull()
    expect(liveRetrieval(vocab, 'not about AS9 today', 'not about AS9 today')).toBeNull()
  })
  it('searches every gate word for a job with no reference doc and no glossary', () => {
    const bare = pastMeetingVocabulary(indexReferenceDoc(''), [], [])
    expect(liveRetrieval(bare, 'Atlas budget', 'Atlas budget')).toBeNull()
    expect(liveRetrieval(bare, 'Ledger_v2 budget', 'Ledger_v2 budget')?.search).toEqual([
      ['ledger v2', 'ledger underscore v2'],
      ['budget'],
    ])
  })
})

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
    const hits = liveHits(db, 2, 2, r.search, r.identifiers)
    // the token-only segment shares words, not the identifier: it stays out
    expect(hits.map((h) => [h.meetingId, h.time])).toEqual([[1, 0]])
    const drift = liveRetrieval(vocab, 'what about the 7,200 limit', 'what about the 7,200 limit')!
    expect(liveHits(db, 2, 2, drift.search, drift.identifiers).map((h) => h.meetingId)).toEqual([3])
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
