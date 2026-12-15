import { CoverageLedger } from '../../../assistant/coach/coverage/ledger'
import { buildCoverageCatalog } from '../../../assistant/coach/coverage/catalog'
import { describe, expect, it } from 'vitest'
import {
  answerRequest,
  automaticAnswerRequest,
  coachRequest,
  promptMismatchCategories,
  type AssistSettings,
  type AssistSnapshot,
} from './suggestion-requests'
import type { CompletedTurn } from '../../../turns/types'
import type { AssistImage } from '../../../assistant/types'
import type { SuggestionRequest } from './suggestion-runner'
import { topicSwitchWindow } from '../../../assistant/answer-context/topic-switch-fixture'
const settings: AssistSettings = {
  anthropicApiKey: 'key',
  anthropicWorkspaceId: '',
  nudgeModel: 'nudge',
  answerModel: 'answer',
  classifierModel: 'classifier',
  whisperMode: 'smart',
  nudgeCooldownSec: 5,
  coachWhileTalking: true,
}
const snapshot = (): AssistSnapshot => ({
  meetingId: 1,
  atMs: 100,
  system: 'job notes glossary',
  window: [{ speaker: 0, isUser: true, text: 'We covered the rollout plan' }],
  recent: ['Earlier answer'],
  told: [],
  meetingText: 'Attendees: Dana (CFO). Goal: agree pilot scope.',
  contextRevision: 2,
  groundingContextId: 7,
})
describe('meeting context in requests', () => {
  it('answers in both lanes with the meeting context and its revision, and no slide material', () => {
    for (const lane of ['ambient', 'hotkey'] as const) {
      const req = answerRequest(snapshot(), settings, lane)
      expect(req.userContent).toContain('<meeting-context>')
      expect(req.userContent).toContain('Goal: agree pilot scope.')
      expect(req.contextRevision).toBe(2)
      expect(req.cacheableContext).toBeUndefined()
      expect(req.system + req.userContent).not.toMatch(/slide|presentation|deck/i)
    }
  })
  it('gives the ordinary coach the meeting context and captures it immutably', () => {
    const snap = snapshot()
    const req = coachRequest(snap, settings, { excerpt: 'rollout', reason: 'long' }, () => true)
    snap.meetingText = 'mutated'
    expect(req.userContent).toContain('Goal: agree pilot scope.')
    expect(req.userContent).not.toContain('mutated')
    expect(req.system).toBe('job notes glossary')
    expect(req.contextRevision).toBe(2)
    expect(req.system + req.userContent).not.toMatch(/slide|presentation|deck/i)
  })
  it('omits the context block entirely when the meeting has none', () => {
    const req = answerRequest({ ...snapshot(), meetingText: '' }, settings, 'hotkey')
    expect(req.userContent).not.toContain('<meeting-context>')
  })
})

it.each(['points', 'smart', 'full'] as const)(
  'uses proportionate initial depth in both lanes in %s mode',
  (whisperMode) => {
    for (const lane of ['ambient', 'hotkey'] as const) {
      for (const text of [
        'They want three to four subgraphs. I had about five.',
        'Can you implement a linked list in JavaScript?',
        'Did you use the unclear technology?',
      ]) {
        const snap = snapshot()
        snap.window = [{ speaker: 1, isUser: false, text }]
        const request = answerRequest(snap, { ...settings, whisperMode }, lane)
        expect(request.userContent).toContain('15-40 words')
        expect(request.userContent).toContain('Technical nouns alone')
        expect(request.userContent).toContain('only when implementation/code is requested')
        expect(request.userContent).not.toContain('artifact is useful')
        expect(request.userContent).not.toContain('artifact when useful')
      }
    }
  },
)

describe('prompt matching', () => {
  const promptsMatch = (a: SuggestionRequest, b: SuggestionRequest): boolean =>
    promptMismatchCategories(a, b).length === 0
  const turn = { text: 'Why?', speaker: 1 } as unknown as CompletedTurn
  const base = (): SuggestionRequest => automaticAnswerRequest(snapshot(), settings, turn, [turn])

  it('ignores only audio time and the accept closure', () => {
    expect(promptsMatch(base(), { ...base(), atMs: 999, accept: () => true })).toBe(true)
  })
  it('differs on any prompt field, including contextRevision and delivery', () => {
    for (const change of [
      { userContent: 'other' },
      { model: 'other' },
      { groundingContextId: 9 },
      { contextRevision: 4 },
      { delivery: 'buffered' as const },
    ])
      expect(promptsMatch(base(), { ...base(), ...change })).toBe(false)
  })
  it('matches a rebuilt request with the same told stories and split window, and only then', () => {
    const { window, question } = topicSwitchWindow(2)
    const asked = {
      text: 'Other than Lambda?',
      speaker: 0,
      startMs: question.startMs,
    } as CompletedTurn
    const live = (told: AssistSnapshot['told']): SuggestionRequest =>
      automaticAnswerRequest(
        { ...snapshot(), window: [...window], told: [...told] },
        settings,
        asked,
        [asked],
      )
    const story = { headline: 'At Acme I ran the federation.', detail: 'Invoicing was mine.' }
    expect(live([story]).userContent).toContain('Current exchange')
    expect(promptsMatch(live([story]), live([story]))).toBe(true)
    expect(promptsMatch(live([story]), live([story, { headline: 'New', detail: '' }]))).toBe(false)
  })
  it('is one prompt for every accepted verdict except a reference answer', () => {
    // built before the classifier speaks and rebuilt after: the verdict is not in it
    expect(promptsMatch(base(), base())).toBe(true)
    expect(base().userContent).not.toMatch(/\(a (?:question|request|objection)\)|put to Me\./)
    const reference = automaticAnswerRequest(snapshot(), settings, turn, [turn], 'reference')
    expect(reference.userContent).toContain('put to another participant')
    expect(promptsMatch(base(), reference)).toBe(false)
  })
  it('compares a field it has never heard of by default', () => {
    const future = { ...base(), someFutureField: 'x' } as unknown as SuggestionRequest
    expect(promptsMatch(base(), future)).toBe(false)
    expect(promptMismatchCategories(base(), future)).toEqual(['other'])
    expect(promptsMatch(future, { ...future })).toBe(true)
  })
  it('reports bounded names for actual prompt changes without exposing values', () => {
    const a = base()
    const b = {
      ...a,
      model: 'private-model',
      userContent: 'private conversation',
      maxTokens: 999,
      system: 'secret grounding',
    }
    expect(promptMismatchCategories(a, b)).toEqual([
      'grounding-context',
      'model-profile',
      'user-content',
    ])
    expect(promptsMatch(a, b)).toBe(false)
    const snap = snapshot()
    const first = automaticAnswerRequest(snap, settings, turn, [turn])
    snap.told = [{ headline: 'An answer just completed', detail: 'New factual content' }]
    expect(
      promptMismatchCategories(first, automaticAnswerRequest(snap, settings, turn, [turn])),
    ).toEqual(['user-content'])
  })
  it('never matches a request holding a screenshot, and compares turn spans by identity', () => {
    const image = { mediaType: 'image/png', base64: 'x' } as unknown as AssistImage
    expect(promptsMatch({ ...base(), image }, { ...base(), image })).toBe(false)
    const span = { startMs: 1, endMs: 2, completedAt: 3 }
    expect(
      promptsMatch(
        { ...base(), diagnosticTurns: [span] },
        { ...base(), diagnosticTurns: [{ ...span }] },
      ),
    ).toBe(false)
  })
})

it('keeps meeting coverage exclusively in coach prompts and leaves speculative equality exact', () => {
  const ledger = new CoverageLedger(buildCoverageCatalog({ notes: 'Database migration rollback' }))
  ledger.final({
    channel: 0,
    speaker: 1,
    role: 'user',
    tStartMs: 0,
    tEndMs: 100,
    text: 'Database migration rollback worked.',
  })
  const snap = snapshot()
  const covered = { ...snap, coverage: ledger.snapshot() }
  const turn = {
    id: 1,
    channel: 1,
    text: 'How did the migration work?',
    speaker: 2,
    startMs: 0,
  } as CompletedTurn
  const before = automaticAnswerRequest(snap, settings, turn, [turn])
  const after = automaticAnswerRequest(covered, settings, turn, [turn])
  expect(after).toEqual(before)
  expect(promptMismatchCategories(before, after)).toEqual([])
  expect(answerRequest(covered, settings, 'hotkey')).toEqual(
    answerRequest(snap, settings, 'hotkey'),
  )
  const coach = coachRequest(covered, settings, { excerpt: 'database', reason: 'long' }, () => true)
  ledger.retract(1)
  expect(coach.userContent).toContain('Database migration rollback worked.')
  expect(coach.userContent).toContain('Never introduce a technology')
  expect(coach.userContent).toContain('Shown suggestions are not spoken evidence')
})

describe('steering in requests', () => {
  const steered = (revision: number, block: string): AssistSnapshot => ({
    ...snapshot(),
    steering: { revision, block },
  })
  const turn = {
    text: 'What did the pilot cost?',
    speaker: 1,
    startMs: 0,
  } as unknown as CompletedTurn

  it('answers and next points carry the block as private input and the revision as a tag', () => {
    const answer = answerRequest(steered(4, 'STEER: be brief'), settings, 'hotkey')
    const coach = coachRequest(
      steered(4, 'STEER: be brief'),
      settings,
      { excerpt: 'x', reason: 'long' },
      () => true,
    )
    for (const req of [answer, coach]) {
      expect(req.steeringRevision).toBe(4)
      expect(req.privateInput).toEqual({ lead: 'STEER: be brief' })
      expect(req.userContent).not.toContain('STEER')
    }
  })

  it('an empty block keeps the revision but sends nothing private', () => {
    const req = answerRequest(steered(5, ''), settings, 'ambient')
    expect(req.steeringRevision).toBe(5)
    expect(req).not.toHaveProperty('privateInput')
  })

  it('without steering a request is exactly what it was before', () => {
    const req = answerRequest(snapshot(), settings, 'hotkey')
    expect(req).not.toHaveProperty('steeringRevision')
    expect(req).not.toHaveProperty('privateInput')
    expect(promptMismatchCategories(req, answerRequest(snapshot(), settings, 'hotkey'))).toEqual([])
  })

  it('a speculation never matches a rebuild under another steering revision or block', () => {
    const at = (snap: AssistSnapshot): SuggestionRequest =>
      automaticAnswerRequest(snap, settings, turn, [turn])
    expect(promptMismatchCategories(at(steered(1, 'a')), at(steered(1, 'a')))).toEqual([])
    expect(promptMismatchCategories(at(steered(1, 'a')), at(steered(2, 'a')))).toEqual(['steering'])
    expect(promptMismatchCategories(at(steered(1, 'a')), at(steered(1, 'b')))).toEqual(['steering'])
    expect(promptMismatchCategories(at(snapshot()), at(steered(1, '')))).toEqual(['steering'])
  })
})
