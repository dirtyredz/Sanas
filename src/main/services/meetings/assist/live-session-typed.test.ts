vi.mock('../../../paths/out-path', () => ({ outPath: (...s: string[]) => s.join('/') }))
vi.mock('../../../db/index', () => ({ getDb: () => ({ name: 'test.db' }) }))
vi.mock('../../../db/repos/job/memory/approved', () => ({
  getApprovedMemory: () => ({ text: '' }),
  ordinaryJob: () => false,
}))
vi.mock('../../../db/repos/meeting/meetings', () => ({ getMeeting: () => ({ practice: false }) }))
import { afterEach, expect, it, vi } from 'vitest'
import type { AssistRequest } from '../../assistant/types'
const f = vi.hoisted(() => ({
  requests: [] as AssistRequest[],
  queries: [] as { resolve: (reply: unknown) => void }[],
}))
vi.mock('../../../config/settings', () => ({
  loadSettings: () => ({ anthropicApiKey: 'key', whisperMode: 'smart', coachWhileTalking: false }),
}))
vi.mock('../../../db/repos/job/job-reference-doc', () => ({ getJobReferenceDoc: () => null }))
vi.mock('../../../db/repos/meeting/meeting-grounding', () => ({
  getMeetingGrounding: () => ({ resume: null, interviewProfile: '', hasBiography: false }),
}))
vi.mock('../../../db/repos/job/jobs', () => ({
  getJob: () => ({
    name: 'Example',
    notes: '',
    talkingPoints: '',
    persona: '',
    companyInfo: '',
    projectScope: '',
  }),
}))
vi.mock('../../../db/repos/job/glossary', () => ({ listGlossary: () => [{ term: 'AS9' }] }))
vi.mock('../../../db/repos/meeting/meeting-context', () => ({
  getMeetingContext: () => ({ meetingId: 1, revision: 0, text: '' }),
}))
vi.mock('../../../db/repos/suggestion/suggestion-grounding', () => ({
  saveMeetingGrounding: () => 1,
  detailSource: vi.fn(),
  existingDetail: () => undefined,
}))
vi.mock('../../../db/repos/suggestion/suggestions', () => ({ insertSuggestion: vi.fn() }))
vi.mock('../../../db/repos/transcript/speakers', () => ({ speakerNameMap: () => new Map() }))
vi.mock('../../../windows/broadcast', () => ({ broadcast: vi.fn() }))
vi.mock('../status/live-meeting', () => ({ liveMeetingId: () => 1, isLiveMeeting: () => true }))
vi.mock('../status/post-processing', () => ({
  markPostProcessing: vi.fn(),
  clearPostProcessing: vi.fn(),
}))
vi.mock('../../history/live/worker-client', () => ({
  historyWorker: () => ({
    warm: vi.fn(),
    query: () => new Promise((resolve) => f.queries.push({ resolve })),
  }),
}))
vi.mock('../../assistant/provider/claude', () => ({
  claudeProvider: {
    complete: async (req: AssistRequest) => {
      f.requests.push(req)
      return 'answer'
    },
  },
}))
vi.mock('@shared/ipc', () => ({ IPC: { SuggestionEvent: 'suggestion' } }))
import { LiveSession } from './live-session'

// The typed lane's past-meeting retrieval: the request waits (25 ms) for evidence, the hotkey
// lane reads busy meanwhile, a new Start or a relabel cancels it, and a timeout continues
// without evidence.

const EVIDENCE = '\n\nHistorical same-job evidence\n[transcript: Kickoff · 2026-11-01 · 0:30]\nx'
const reply = { text: EVIDENCE, queryMs: 1, snippets: 1 }
const typed = { meetingId: 1, kind: 'typed', text: 'what does AS9 do here?' } as const
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  f.requests.length = 0
  f.queries.length = 0
  vi.useRealTimers()
})

it('holds the lane while it waits, then starts the request with the evidence', async () => {
  vi.useFakeTimers() // the 25 ms budget must not run out on a loaded machine
  const session = new LiveSession(() => 100)
  session.begin(1)
  expect(session.request(typed)).toEqual({ accepted: true })
  expect(f.queries).toHaveLength(1)
  expect(f.requests).toHaveLength(0)
  expect(session.canRequest()).toBe(false) // a capture cannot start meanwhile
  expect(session.request({ ...typed, text: 'AS9 again' })).toMatchObject({
    accepted: false,
    reason: 'busy',
  })
  f.queries[0].resolve(reply)
  await vi.advanceTimersByTimeAsync(0)
  expect(f.requests).toHaveLength(1)
  expect(f.requests[0].userContent).toContain(EVIDENCE)
  session.assistance.halt()
})

it('an admitted chat Send keeps the lane through retrieval: Answer now is busy, the Send dispatches once', async () => {
  vi.useFakeTimers()
  const session = new LiveSession(() => 100)
  session.begin(1)
  session.final(
    { speaker: 0, isUser: false, text: 'hello there' },
    { channel: 0, speaker: 0, role: 'other', tStartMs: 0, tEndMs: 500, text: 'hello there' },
  )
  const message = 'what did we agree about AS9?'
  expect(session.sendChat(1, message)).toEqual({ accepted: true, turnId: 1 })
  expect(f.queries).toHaveLength(1) // the Send waits on past-meeting evidence
  expect(session.assistance.answerNow()).toBe('busy')
  expect(f.requests).toHaveLength(0)
  f.queries[0].resolve(reply)
  await vi.advanceTimersByTimeAsync(0)
  expect(f.requests).toHaveLength(1)
  expect(f.requests[0].userContent).toContain(message)
  expect(session.chat.snapshot(1).turns[0].status).not.toBe('failed')
  session.assistance.halt()
})

it('a request naming no identifier is never searched and starts at once', async () => {
  const session = new LiveSession(() => 100)
  session.begin(1)
  session.request({ ...typed, text: 'explain the dashboard' })
  await flush()
  expect(f.queries).toHaveLength(0)
  expect(f.requests).toHaveLength(1)
  session.assistance.halt()
})

it('a new Start or a relabel cancels the waiting request: nothing is dispatched', async () => {
  const session = new LiveSession(() => 100)
  session.begin(1)
  session.request(typed)
  session.begin(1)
  expect(session.canRequest()).toBe(true)
  f.queries[0].resolve(reply)
  await flush()
  expect(f.requests).toHaveLength(0)

  session.request(typed)
  session.relabel(1, false)
  expect(session.canRequest()).toBe(true)
  f.queries[1].resolve(reply)
  await flush()
  expect(f.requests).toHaveLength(0)
  session.assistance.halt()
})

it('a retrieval that times out continues without evidence', async () => {
  vi.useFakeTimers()
  const session = new LiveSession(() => 100)
  session.begin(1)
  session.request(typed)
  await vi.advanceTimersByTimeAsync(25)
  expect(f.requests).toHaveLength(1)
  expect(f.requests[0].userContent).not.toContain('Historical same-job evidence')
  f.queries[0].resolve(reply) // late: cannot change the frozen request
  await vi.advanceTimersByTimeAsync(0)
  expect(f.requests).toHaveLength(1)
  session.assistance.halt()
})
