import { afterEach, expect, it, vi } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import type { Database } from 'better-sqlite3'
import { sqliteTestDatabase } from '../../testing/sqlite-test-database'
const mock = vi.hoisted(() => ({ db: null as unknown as Database }))
vi.mock('../../index', () => ({ getDb: () => mock.db }))
import { runMigrations, schemaVersion } from '../../migrations'
import { CHAT_STORED_MAX_MESSAGES } from '@shared/live-controls/chat'
import { ensureDefaultJob } from '../job/jobs'
import { createMeeting } from './meeting-create'
import { insertChatMessage, listChatMessages, reassignChatMessages } from './meeting-chat-messages'

let sqlite: DatabaseSync
function setup(): { a: number; b: number } {
  const opened = sqliteTestDatabase()
  sqlite = opened.sqlite
  mock.db = opened.db
  runMigrations(mock.db)
  const job = ensureDefaultJob()
  return { a: createMeeting(job, 'A', {}), b: createMeeting(job, 'B', {}) }
}
afterEach(() => sqlite?.close())

const owner = (turnId: number, text = 'note') => ({
  turnId,
  role: 'owner' as const,
  text,
  createdAt: 1000 + turnId,
})

it('stores and lists messages in time order with attachment metadata and status', () => {
  const { a } = setup()
  insertChatMessage(a, {
    ...owner(1, 'look at this'),
    attachment: { source: 'file', label: 'chart.png' },
  })
  insertChatMessage(a, {
    turnId: 1,
    role: 'agent',
    text: 'a chart',
    createdAt: 2000,
    status: 'done',
  })
  expect(listChatMessages(a)).toEqual([
    { ...owner(1, 'look at this'), attachment: { source: 'file', label: 'chart.png' } },
    { turnId: 1, role: 'agent', text: 'a chart', createdAt: 2000, status: 'done' },
  ])
})

it('keeps at most CHAT_STORED_MAX_MESSAGES per meeting, independently per meeting', () => {
  const { a, b } = setup()
  for (let i = 1; i <= CHAT_STORED_MAX_MESSAGES + 5; i++) insertChatMessage(a, owner(i))
  insertChatMessage(b, owner(1))
  expect(listChatMessages(a)).toHaveLength(CHAT_STORED_MAX_MESSAGES)
  expect(listChatMessages(b)).toHaveLength(1)
})

it('is deleted with the meeting and follows a merge', () => {
  const { a, b } = setup()
  insertChatMessage(a, owner(1))
  insertChatMessage(b, owner(2))
  reassignChatMessages(b, a)
  expect(listChatMessages(a).map((m) => m.turnId)).toEqual([1, 2])
  sqlite.prepare('DELETE FROM meetings WHERE id = ?').run(a)
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM meeting_chat_messages').get()).toEqual({ n: 0 })
})

it('upgrades a v17 database additively, keeping every existing row', () => {
  const { a } = setup()
  sqlite.exec('DROP TABLE meeting_chat_messages; PRAGMA user_version = 17')
  const before = sqlite.prepare('SELECT COUNT(*) AS n FROM meetings').get()
  runMigrations(mock.db)
  expect(mock.db.pragma('user_version', { simple: true })).toBe(schemaVersion)
  expect(schemaVersion).toBe(18)
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM meetings').get()).toEqual(before)
  insertChatMessage(a, owner(1))
  expect(listChatMessages(a)).toHaveLength(1)
  runMigrations(mock.db) // idempotent
})
