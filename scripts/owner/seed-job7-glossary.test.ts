import { afterEach, expect, it } from 'vitest'
import type { Database } from 'better-sqlite3'
import type { DatabaseSync } from 'node:sqlite'
import { sqliteTestDatabase } from '../../src/main/db/testing/sqlite-test-database'
import { runMigrations } from '../../src/main/db/migrations'
import { applySeed, planSeed, TERMS } from './seed-job7-glossary.cjs'

let sqlite: DatabaseSync | undefined
afterEach(() => {
  sqlite?.close()
  sqlite = undefined
})

function fixture(name = 'CBC'): Database {
  const opened = sqliteTestDatabase()
  sqlite = opened.sqlite
  runMigrations(opened.db)
  opened.db.exec(`INSERT INTO jobs (id, name) VALUES (3, 'Other'), (7, '${name}')`)
  opened.db.exec(
    `INSERT INTO glossary (job_id, term, note) VALUES (3, 'Datasource', ''), (7, 'hipaa', 'kept')`,
  )
  return opened.db
}
const terms = (db: Database, jobId: number) =>
  (
    db.prepare('SELECT term, note FROM glossary WHERE job_id = ? ORDER BY id').all(jobId) as {
      term: string
      note: string
    }[]
  ).map((r) => ({ ...r }))
const job = (db: Database) => ({
  ...(db.prepare('SELECT * FROM jobs WHERE id = 7').get() as object),
})

it('show lists the missing terms case-insensitively and writes nothing', () => {
  const db = fixture()
  const plan = planSeed(db)
  expect(plan.skip.map(([t]) => t)).toEqual(['HIPAA'])
  expect(plan.add).toHaveLength(TERMS.length - 1)
  expect(terms(db, 7)).toEqual([{ term: 'hipaa', note: 'kept' }])
})

it('apply adds only the missing terms to job 7, keeps the job row and other jobs, and is idempotent', () => {
  const db = fixture()
  const before = job(db)
  const result = applySeed(db)
  expect(result.add).toHaveLength(TERMS.length - 1)
  expect(result.total).toBe(TERMS.length)
  const rows = terms(db, 7)
  expect(rows[0]).toEqual({ term: 'hipaa', note: 'kept' })
  expect(rows).toContainEqual({ term: 'BAA', note: 'Business Associate Agreement' })
  expect(rows).toContainEqual({ term: 'Control Source', note: '' })
  expect(job(db)).toEqual(before)
  expect(terms(db, 3)).toEqual([{ term: 'Datasource', note: '' }])
  expect(applySeed(db).add).toEqual([])
  expect(terms(db, 7)).toHaveLength(TERMS.length)
})

it('refuses a job 7 that is not CBC and writes nothing', () => {
  const db = fixture('Renamed')
  expect(() => applySeed(db)).toThrow(/expected "CBC"; nothing written/)
  expect(terms(db, 7)).toHaveLength(1)
})

it('seeds no term the STT budget would drop', async () => {
  const { fitKeyterms } = await import('../../src/main/services/stt/keyterm-budget')
  const all = TERMS.map(([t]) => t)
  expect(fitKeyterms(all)).toEqual(all)
})
