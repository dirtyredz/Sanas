import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from 'better-sqlite3'
import { DatabaseSync } from 'node:sqlite'
import { sqliteTestDatabase } from '../../src/main/db/testing/sqlite-test-database'
import { runMigrations } from '../../src/main/db/migrations'
import { applyExclusive, applySeed, planSeed, TERMS } from './seed-job7-glossary.cjs'
import { findBlockingProcesses } from './sanas-process-guard.cjs'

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

const sanas = { pid: 10, name: 'Sanas.exe', commandLine: 'C:/Program Files/Sanas/Sanas.exe' }
const devElectron = {
  pid: 11,
  name: 'electron.exe',
  commandLine: 'C:/Users/dirty/projects/sanas/node_modules/electron/dist/electron.exe .',
}
const otherElectron = {
  pid: 12,
  name: 'electron.exe',
  commandLine: 'C:\Apps\Code\electron.exe --type=renderer',
}

it('process guard blocks packaged Sanas and any electron/node run of sanas, not unrelated ones or itself', () => {
  const blocking = findBlockingProcesses([sanas, devElectron, otherElectron], 99)
  expect(blocking.map((p) => p.pid)).toEqual([10, 11])
  expect(findBlockingProcesses([otherElectron], 99)).toEqual([])
  expect(findBlockingProcesses([devElectron], 11)).toEqual([])
})

describe('apply against a disposable file db', () => {
  let dir: string
  let dbPath: string
  const open: DatabaseSync[] = []
  const connect = (): DatabaseSync => {
    const c = new DatabaseSync(dbPath)
    open.push(c)
    return c
  }
  const glossaryCount = (): number => {
    for (const old of open) if (old.isOpen) old.close()
    const c = connect()
    return (c.prepare('SELECT COUNT(*) AS n FROM glossary').get() as { n: number }).n
  }
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sanas-seed-'))
    dbPath = join(dir, 'sanas.db')
    const c = connect()
    c.exec('PRAGMA journal_mode = WAL')
    c.exec('CREATE TABLE jobs (id INTEGER PRIMARY KEY, name TEXT)')
    c.exec('CREATE TABLE glossary (id INTEGER PRIMARY KEY, job_id INTEGER, term TEXT, note TEXT)')
    c.exec("INSERT INTO jobs (id, name) VALUES (7, 'CBC')")
    c.close()
    open.length = 0
  })
  afterEach(() => {
    for (const c of open) if (c.isOpen) c.close()
    open.length = 0
    rmSync(dir, { recursive: true, force: true })
  })

  it('seeds under an exclusive lock, backs up first, and locks other writers out meanwhile', () => {
    const db = connect()
    const result = applyExclusive(db, dbPath, join(dir, 'bak'), () => [])
    expect(result.add).toHaveLength(TERMS.length)
    expect(existsSync(join(dir, 'bak'))).toBe(true)
    const intruder = connect()
    expect(() => intruder.exec("INSERT INTO glossary (job_id, term) VALUES (7, 'x')")).toThrow()
    db.close()
    expect(glossaryCount()).toBe(TERMS.length)
  })

  it('refuses, writing nothing and taking no backup, while another connection holds the db', () => {
    const holder = connect()
    holder.exec('PRAGMA locking_mode = EXCLUSIVE')
    holder.exec('BEGIN EXCLUSIVE')
    expect(() => applyExclusive(connect(), dbPath, join(dir, 'bak'), () => [])).toThrow()
    expect(existsSync(join(dir, 'bak'))).toBe(false)
    holder.exec('ROLLBACK')
    holder.close()
    expect(glossaryCount()).toBe(0)
  })

  it('refuses when Sanas is found, before or after the lock, leaving the glossary untouched', () => {
    const running = /Sanas may be running/
    const before = (): (typeof sanas)[] => [devElectron]
    expect(() => applyExclusive(connect(), dbPath, join(dir, 'bak'), before)).toThrow(running)
    let calls = 0
    const late = (): (typeof sanas)[] => (++calls > 1 ? [sanas] : [])
    expect(() => applyExclusive(connect(), dbPath, join(dir, 'bak2'), late)).toThrow(running)
    expect(existsSync(join(dir, 'bak2'))).toBe(false)
    expect(glossaryCount()).toBe(0)
  })
})
