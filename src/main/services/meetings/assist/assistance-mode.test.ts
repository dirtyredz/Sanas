import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Database } from 'better-sqlite3'
import type { DatabaseSync } from 'node:sqlite'
import { sqliteTestDatabase } from '../../../db/testing/sqlite-test-database'
const mock = vi.hoisted(() => ({ db: null as unknown as Database }))
vi.mock('../../../db/index', () => ({ getDb: () => mock.db }))
import { runMigrations } from '../../../db/migrations'
import { createJob, ensureDefaultJob } from '../../../db/repos/job/jobs'
import { setJobResume } from '../../../db/repos/job/job-resume'
import { createMeeting } from '../../../db/repos/meeting/meeting-create'
import { getMeetingContext } from '../../../db/repos/meeting/meeting-context'
import { getMeetingGrounding } from '../../../db/repos/meeting/meeting-grounding'
import { resolveStartGrounding } from '../context/grounding/start-grounding'
import type { StartRequest } from '../context/grounding/start-request'
import { MeetingPrompts } from './meeting-prompts'
import { answerNowRequest, automaticAnswerRequest } from './suggestion/suggestion-requests'
import { manualRequest } from './manual/manual-requests'
import { resolveAssistanceMode } from '@shared/meeting/assistance-mode'
import type { CompletedTurn } from '../../turns/types'

// The assistance mode end to end (DECISIONS 2026-12-01): Start resolves it, the meeting row
// freezes it, and the meeting's prompts and every request built from them follow it.

let sqlite: DatabaseSync
let jobId = 0
afterEach(() => sqlite?.close())

function start(request: StartRequest, resume: boolean, profile = ''): number {
  const opened = sqliteTestDatabase()
  sqlite = opened.sqlite
  mock.db = opened.db
  runMigrations(mock.db)
  ensureDefaultJob()
  const job = (jobId = createJob('Acme').id)
  if (resume) setJobResume(job, { name: 'cv.pdf', text: 'ResumeCo: led the Java migration' })
  return createMeeting(job, 'Meeting', resolveStartGrounding(job, request, profile))
}

function begin(id: number): MeetingPrompts {
  const prompts = new MeetingPrompts()
  prompts.begin(jobId, getMeetingContext(id))
  return prompts
}

const settings = {
  anthropicApiKey: 'k',
  anthropicWorkspaceId: '',
  nudgeModel: 'n',
  answerModel: 'a',
  classifierModel: 'c',
  whisperMode: 'smart' as const,
  nudgeCooldownSec: 0,
  coachWhileTalking: false,
}
const turn: CompletedTurn = {
  id: 1,
  channel: 0,
  speaker: 1,
  role: 'other',
  text: 'Should the mapping be agentic or deterministic?',
  startMs: 0,
  endMs: 900,
  words: 7,
  fragments: 1,
  completedAt: 900,
  reason: 'endpoint',
}

function requests(prompts: MeetingPrompts, id: number) {
  const snap = {
    ...prompts.snapshot(),
    meetingId: id,
    atMs: 1000,
    window: [{ speaker: 1, isUser: false, text: turn.text, tStartMs: 0, tEndMs: 900 }],
    recent: [],
    told: [{ headline: 'Use LangChain for v1', detail: '' }],
  }
  return {
    automatic: automaticAnswerRequest(snap, settings, turn, [turn]),
    reference: automaticAnswerRequest(snap, settings, turn, [turn], 'reference'),
    answerNow: answerNowRequest(snap, settings, {
      ...turn,
      open: false,
    }),
    typed: manualRequest(snap, settings, { meetingId: id, kind: 'typed', text: 'any questions?' }),
  }
}

describe('assistance mode resolution', () => {
  it('meeting 72 inputs (no resume, no profile, not practice, no explicit toggle) => work', () => {
    expect(resolveAssistanceMode(undefined, false, false)).toBe('work')
    const id = start({}, false, '')
    expect(getMeetingGrounding(id)).toMatchObject({ mode: 'work', hasBiography: false })
  })

  it.each([
    ['ordinary work meeting', {}, false, '', 'work'],
    ['explicit interview without biography', { interview: true }, false, '', 'interview'],
    ['resume defaults to interview', {}, true, '', 'interview'],
    ['explicit work with a resume', { interview: false }, true, 'Profile', 'work'],
    ['empty-profile mock', { practice: true }, false, '', 'interview'],
  ] as const)('%s', (_, request, resume, profile, mode) => {
    const id = start(request, resume, profile)
    expect(getMeetingGrounding(id).mode).toBe(mode)
    const prompts = begin(id)
    expect(prompts.snapshot().assistanceMode).toBe(mode)
    const system = prompts.snapshot().system
    const r = requests(prompts, id)
    if (mode === 'work') {
      expect(system).toContain('This is a working meeting, not an interview')
      expect(system).toContain('No reflexive agreement')
      expect(system).not.toContain('Mark the filler')
      expect(system).not.toContain('No resume or interview profile is attached')
      expect(system).not.toContain('<interview_profile>')
      if (resume) expect(system).toContain("the user's own background")
      expect(r.automatic.userContent).toContain("offer Me's own view")
      expect(r.automatic.userContent).toContain('rather than to Me or the\nroom, output exactly')
      expect(r.reference.userContent).toContain('give the owner reference help')
      expect(r.answerNow.userContent).toContain("Give Me's contribution to THAT")
      expect(r.answerNow.userContent).toContain('Points already suggested to Me')
      expect(r.answerNow.userContent).toContain('You must still answer the current question.')
      for (const req of Object.values(r)) {
        expect(req.userContent).not.toContain('open experience asks')
        expect(req.userContent).not.toContain('Improvised filler stays wrapped')
      }
    } else {
      expect(system).toContain('Mark the filler')
      expect(system).not.toContain('This is a working meeting')
      if (!resume) expect(system).toContain('No resume or interview profile is attached')
      expect(r.automatic.userContent).toContain('reply to the\nobjection')
      expect(r.answerNow.userContent).toContain('Stories and answers already given to Me')
      expect(r.typed.userContent).toContain('Improvised filler stays wrapped')
    }
  })

  it('the frozen row wins over later Start inputs, and More detail keeps the source grounding', () => {
    const id = start({}, false)
    const prompts = begin(id)
    const source = prompts.snapshot()
    const detail = manualRequest(
      { ...source, meetingId: id, atMs: 0, window: [], recent: [], told: [] },
      settings,
      { meetingId: id, kind: 'detail', sourceSuggestionId: 9 },
      {
        id: 9,
        meetingId: id,
        purpose: 'answer',
        manualKind: 'typed',
        text: '**Prefer deterministic mapping for v1.**',
        promptWindow: 'p',
        requestText: 'q',
        system: source.system,
        groundingContextId: source.groundingContextId!,
        contextRevision: 0,
      } as never,
    )
    expect(detail.system).toBe(source.system)
    expect(detail.system).toContain('This is a working meeting')
    expect(sqlite.prepare('SELECT assistance_mode FROM meetings WHERE id = ?').get(id)).toEqual({
      assistance_mode: 'work',
    })
  })
})

describe('v17 backfill', () => {
  it('marks only meetings with a kept interview signal as interview', () => {
    const opened = sqliteTestDatabase()
    sqlite = opened.sqlite
    mock.db = opened.db
    runMigrations(mock.db)
    const job = ensureDefaultJob()
    sqlite.exec('ALTER TABLE meetings DROP COLUMN assistance_mode; PRAGMA user_version = 16')
    const insert = sqlite.prepare(
      'INSERT INTO meetings (job_id, title, practice, resume_text, interview_profile) VALUES (?, ?, ?, ?, ?)',
    )
    insert.run(job, 'work', 0, '', '')
    insert.run(job, 'mock', 1, '', '')
    insert.run(job, 'resume', 0, 'cv', '')
    insert.run(job, 'profile', 0, '', 'bio')
    runMigrations(mock.db)
    expect(
      sqlite.prepare('SELECT title, assistance_mode AS m FROM meetings ORDER BY id').all(),
    ).toEqual([
      { title: 'work', m: 'work' },
      { title: 'mock', m: 'interview' },
      { title: 'resume', m: 'interview' },
      { title: 'profile', m: 'interview' },
    ])
  })
})
