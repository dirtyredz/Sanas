import { expect, it } from 'vitest'
import { sqliteTestDatabase } from '../../../db/testing/sqlite-test-database'
import { runMigrations } from '../../../db/migrations'
import { historyStats } from './history-stats'

it('caches counts per job scope and drops them when the eligible history changes', () => {
  const { db, sqlite } = sqliteTestDatabase()
  try {
    runMigrations(db)
    db.exec(`INSERT INTO jobs(id,name) VALUES(2,'Acme');
    INSERT INTO meetings(id,job_id,title,ended_at,practice) VALUES (1,2,'Past','now',0),(2,2,'Current',NULL,0);
    INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES
    (1,0,1000,1,'the bearer token expires'),(1,2000,3000,1,'the dashboard is slow');`)
    const before = historyStats(db, 2, 2)
    expect(before.total).toBe(2)
    expect(before.used(['token'])).toBe(1)

    // An edit to an ended meeting keeps the cached count until the scope changes.
    db.exec(
      `INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES (1,4000,5000,1,'token again')`,
    )
    expect(historyStats(db, 2, 2).used(['token'])).toBe(1)

    db.exec(`INSERT INTO meetings(id,job_id,title,ended_at,practice) VALUES (3,2,'Later','later',0);
    INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES (3,0,1000,1,'a token rotation')`)
    const after = historyStats(db, 2, 2)
    expect(after.total).toBe(4)
    expect(after.used(['token'])).toBe(3)
  } finally {
    sqlite.close()
  }
})

it('evicts old scopes so a long-lived worker does not grow without bound', () => {
  const { db, sqlite } = sqliteTestDatabase()
  try {
    runMigrations(db)
    db.exec(`INSERT INTO jobs(id,name) VALUES(2,'Acme');
    INSERT INTO meetings(id,job_id,title,ended_at,practice) VALUES (1,2,'Past','now',0),(2,2,'Current',NULL,0);
    INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES (1,0,1000,1,'the bearer token');`)
    expect(historyStats(db, 2, 2).used(['token'])).toBe(1)
    db.exec(
      `INSERT INTO segments(meeting_id,t_start_ms,t_end_ms,speaker,text) VALUES (1,2000,3000,1,'token again')`,
    )
    expect(historyStats(db, 2, 2).used(['token'])).toBe(1) // still cached
    for (const currentId of [10, 11, 12]) historyStats(db, 2, currentId)
    expect(historyStats(db, 2, 2).used(['token'])).toBe(2) // evicted, recounted
  } finally {
    sqlite.close()
  }
})
