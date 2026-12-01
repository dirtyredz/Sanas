import { afterEach, expect, it, vi } from 'vitest'
import type { Database } from 'better-sqlite3'
import type { DatabaseSync } from 'node:sqlite'
import { sqliteTestDatabase } from '../../testing/sqlite-test-database'
const mock = vi.hoisted(() => ({ db: null as unknown as Database }))
vi.mock('../../index', () => ({ getDb: () => mock.db }))
import { runMigrations } from '../../migrations'
import { createJob, ensureDefaultJob } from './jobs'
import { getJobReferenceDoc, removeJobReferenceDoc, setJobReferenceDoc } from './job-reference-doc'

let sqlite: DatabaseSync
afterEach(() => sqlite?.close())

it('saves, replaces and removes a per-job reference doc, and cascades with the job', () => {
  const opened = sqliteTestDatabase()
  sqlite = opened.sqlite
  mock.db = opened.db
  runMigrations(mock.db)
  const a = createJob('Acme').id
  const b = createJob('Globex').id
  expect(getJobReferenceDoc(a)).toBeNull()
  expect(setJobReferenceDoc(a, 'notes.md', 'v1')).toMatchObject({ name: 'notes.md', text: 'v1' })
  expect(getJobReferenceDoc(a)?.importedAt).toMatch(/^\d{4}-\d{2}-\d{2} /)
  expect(getJobReferenceDoc(b)).toBeNull()
  expect(setJobReferenceDoc(a, 'n2.txt', 'v2')).toMatchObject({ name: 'n2.txt', text: 'v2' })
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM job_reference_docs').get()).toEqual({ n: 1 })
  removeJobReferenceDoc(a)
  expect(getJobReferenceDoc(a)).toBeNull()
  setJobReferenceDoc(b, 'x.md', 'y')
  sqlite.prepare('DELETE FROM jobs WHERE id = ?').run(b)
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM job_reference_docs').get()).toEqual({ n: 0 })
})

it('refuses the Unsorted bucket and a missing job, leaving no row', () => {
  const opened = sqliteTestDatabase()
  sqlite = opened.sqlite
  mock.db = opened.db
  runMigrations(mock.db)
  expect(() => setJobReferenceDoc(ensureDefaultJob(), 'a.md', 'x')).toThrow('reference doc')
  expect(() => setJobReferenceDoc(999, 'a.md', 'x')).toThrow('Job not found.')
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM job_reference_docs').get()).toEqual({ n: 0 })
})
