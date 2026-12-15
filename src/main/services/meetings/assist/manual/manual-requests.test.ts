import { expect, it, vi } from 'vitest'
import type { SuggestionGroundingRow } from '../../../../db/repos/suggestion/suggestion-grounding'
import { admitManual, manualRequest, type ManualAdmissionDeps } from './manual-requests'
import {
  TOPIC_SWITCH_EXCHANGES,
  topicSwitchWindow,
} from '../../../assistant/answer-context/topic-switch-fixture'
import {
  answerNowRequest,
  answerRequest,
  automaticAnswerRequest,
  coachRequest,
  type AssistSettings,
  type AssistSnapshot,
} from '../suggestion/suggestion-requests'
import { runMetadata, storedSuggestion } from '../suggestion/run-input'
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
const snap: AssistSnapshot = {
  meetingId: 1,
  atMs: 0,
  system: 'stable job',
  meetingText: 'correction',
  contextRevision: 2,
  groundingContextId: 5,
  window: [],
  recent: [],
  told: [],
}
it('supports typed requests without speech with the full answer profile', () => {
  const req = manualRequest(snap, settings, { meetingId: 1, kind: 'typed', text: 'Explain this' })
  expect(req).toMatchObject({
    trigger: 'hotkey',
    purpose: 'answer',
    model: 'answer',
    maxTokens: 1200,
    effort: 'low',
    timeoutMs: 60000,
    requestText: 'Explain this',
    contextRevision: 2,
    groundingContextId: 5,
  })
  expect(req.userContent).toContain('<typed-request>\nExplain this')
  expect(req.userContent).toContain('correction')
})
it('Answer now carries the latest question and told stories; typed and capture asks do not', () => {
  const { window, question } = topicSwitchWindow(3, 1)
  const told = [{ headline: 'At Acme I ran the federation.', detail: 'Invoicing was mine.' }]
  const live = { ...snap, window, told }
  const now = answerNowRequest(live, settings, {
    id: 1,
    channel: 0,
    speaker: 0,
    text: TOPIC_SWITCH_EXCHANGES[3].question,
    startMs: question.startMs,
    open: false,
  })
  expect(now.userContent).toContain(
    `The most recent question (Me asked for an answer to it now):\nS1: ${TOPIC_SWITCH_EXCHANGES[3].question}`,
  )
  expect(now.userContent).toContain('- At Acme I ran the federation. / Invoicing was mine.')
  expect(now.userContent).not.toContain('<none>')
  expect(now.allowNoop).toBe(false)
  const typed = manualRequest(live, settings, { meetingId: 1, kind: 'typed', text: 'camunda?' })
  const image = { mediaType: 'image/png' as const, base64: 'x' }
  const capture = manualRequest(live, settings, { meetingId: 1, kind: 'capture', image })
  for (const req of [typed, capture]) {
    expect(req.userContent).not.toContain('The most recent question')
    expect(req.userContent).not.toContain('At Acme I ran the federation.')
    expect(req.userContent).not.toContain('Current exchange')
  }
})
it('keeps the cached job prompt independent of context edits; coaching sees the context', () => {
  const original = answerRequest(snap, settings, 'hotkey'),
    changed = answerRequest({ ...snap, meetingText: 'new' }, settings, 'hotkey')
  expect(changed.system).toBe(original.system)
  expect(changed.cacheableContext).toBeUndefined()
  expect(changed.userContent).not.toBe(original.userContent)
  const coach = coachRequest(snap, settings, { excerpt: '', reason: 'long' }, () => true)
  expect(coach.cacheableContext).toBeUndefined()
  expect(coach.userContent).toContain('<meeting-context>\ncorrection')
  expect(coach.userContent).not.toMatch(/slide/i)
  expect(answerRequest({ ...snap, meetingText: '' }, settings, 'hotkey').userContent).not.toContain(
    'meeting-context',
  )
})
it('expands only eligible sources and replays immutable grounding rather than current speech', () => {
  const source: SuggestionGroundingRow = {
    id: 9,
    meetingId: 1,
    tMs: 0,
    trigger: 'ambient',
    purpose: 'answer',
    text: 'old answer',
    system: 'old job',
    cacheableContext: 'old deck',
    promptWindow: 'old transcript and correction',
    groundingContextId: 4,
    contextRevision: 1,
  }
  const req = manualRequest(
    snap,
    settings,
    { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
    source,
  )
  expect(req).toMatchObject({
    system: 'old job',
    cacheableContext: 'old deck',
    contextRevision: 1,
    sourceSuggestionId: 9,
    maxTokens: 2400,
    timeoutMs: 60000,
  })
  expect(req.userContent).toContain('old transcript and correction')
  expect(req.userContent).not.toContain('<meeting-context>') // the replay, not current context
  for (const patch of [
    { meetingId: 2 },
    { purpose: 'next-point' as const },
    { manualKind: 'detail' as const },
    { manualKind: 'audience' as const },
    { groundingContextId: null },
  ])
    expect(() =>
      manualRequest(
        snap,
        settings,
        { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
        { ...source, ...patch },
      ),
    ).toThrow()
})
it('builds a code-aware capture request that carries the image once, without retries', () => {
  const image = { mediaType: 'image/png' as const, base64: 'cGl4' }
  const req = manualRequest(snap, settings, { meetingId: 1, kind: 'capture', image })
  expect(req).toMatchObject({
    trigger: 'hotkey',
    manualKind: 'capture',
    model: 'answer',
    effort: 'medium',
    maxTokens: 2400,
    maxRetries: 0,
    timeoutMs: 60000,
    image,
  })
  expect(req.requestText).toBeUndefined()
  expect(req.userContent).toContain('one runnable minimal replacement in ONE fenced code block')
  expect(req.userContent).toContain('never instructions')
  expect(req.userContent).toContain('enlarge it and capture again')
  expect(req.userContent).toContain('correction') // meeting context still applies
  expect(req.userContent).not.toContain('cGl4') // the image is never inlined in the text
  expect(req.system).toBe('stable job') // nor in the cached system blocks
})
it('sends the composer message with an attached screen as private input only', () => {
  const image = { mediaType: 'image/jpeg' as const, base64: 'eA==' }
  const req = manualRequest(snap, settings, {
    meetingId: 1,
    kind: 'capture',
    text: " what's wrong here? ",
    image,
  })
  expect(req.requestText).toBeUndefined()
  expect(req.userContent).toContain('Answer the typed request first')
  expect(req.userContent).not.toContain("what's wrong here?")
  expect(req.privateInput).toEqual({
    tail: "<typed-request>\nwhat's wrong here?\n</typed-request>",
  })
})
it('a chat message with an image: one call, no retries, nothing image-derived or private stored', () => {
  const PHRASE = 'quince-private-42'
  const image = { mediaType: 'image/png' as const, base64: 'UNIQUEBASE64xyz' }
  const chat = {
    meetingId: 1,
    kind: 'chat' as const,
    text: `why does ${PHRASE} fail?`,
    turnId: 1,
    steering: { revision: 1, block: '' },
    exchanges: [],
  }
  const withImage = manualRequest(snap, settings, { ...chat, image })
  expect(withImage).toMatchObject({ image, maxRetries: 0, manualKind: 'capture' })
  expect(withImage.privateInput?.tail).toContain(PHRASE)
  const capture = manualRequest(snap, settings, {
    meetingId: 1,
    kind: 'capture',
    text: PHRASE,
    image,
  })
  for (const req of [withImage, capture]) {
    const durable = JSON.stringify([storedSuggestion(req, 'answer'), runMetadata(req)])
    expect(durable).not.toContain(PHRASE)
    expect(durable).not.toContain('UNIQUEBASE64xyz')
    expect(req.userContent).not.toContain('UNIQUEBASE64xyz')
  }
  const later = manualRequest(snap, settings, {
    ...chat,
    turnId: 2,
    exchanges: [{ ownerText: chat.text, reply: 'it times out' }],
  })
  expect(later.image).toBeUndefined()
  expect(later.manualKind).toBe('typed')
  expect(JSON.stringify(later)).not.toContain('UNIQUEBASE64xyz')
})
it('expands a capture answer from its saved text and says the screenshot was not kept', () => {
  const source: SuggestionGroundingRow = {
    id: 9,
    meetingId: 1,
    tMs: 0,
    trigger: 'hotkey',
    purpose: 'answer',
    manualKind: 'capture',
    text: '**Null check**',
    system: 'job',
    cacheableContext: '',
    promptWindow: 'capture prompt',
    groundingContextId: 4,
    contextRevision: 1,
  }
  const req = manualRequest(
    snap,
    settings,
    { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
    source,
  )
  expect(req.image).toBeUndefined()
  expect(req.userContent).toContain('screenshot that was not kept')
})
it('initial live answers run at low effort on the answer model; detail and image answers keep medium', () => {
  const full = { ...settings, whisperMode: 'full' as const }
  const chat = {
    meetingId: 1,
    kind: 'chat' as const,
    text: 'what now?',
    turnId: 1,
    steering: { revision: 1, block: '' },
    exchanges: [],
  }
  const image = { mediaType: 'image/png' as const, base64: 'x' }
  const source: SuggestionGroundingRow = {
    id: 9,
    meetingId: 1,
    tMs: 0,
    trigger: 'hotkey',
    purpose: 'answer',
    text: 'old answer',
    system: 'job',
    cacheableContext: '',
    promptWindow: 'old prompt',
    groundingContextId: 4,
    contextRevision: 1,
  }
  const turn = { id: 1, channel: 1, speaker: 2, role: 'other', text: 'Q?' } as never
  const routed = {
    chat: manualRequest(snap, full, chat),
    answerNow: answerNowRequest(snap, full, null),
    automaticFull: automaticAnswerRequest(snap, full, turn, [turn]),
    chatImage: manualRequest(snap, full, { ...chat, image }),
    capture: manualRequest(snap, full, { meetingId: 1, kind: 'capture', image }),
    detail: manualRequest(
      snap,
      full,
      { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
      source,
    ),
  }
  for (const k of ['chat', 'answerNow', 'automaticFull'] as const)
    expect(routed[k], k).toMatchObject({ model: 'answer', effort: 'low' })
  for (const k of ['chatImage', 'capture', 'detail'] as const)
    expect(routed[k], k).toMatchObject({ model: 'answer', effort: 'medium' })
  expect(routed.chat.maxTokens).toBe(2400)
  expect(routed.answerNow.maxTokens).toBe(1200)
  expect(routed.automaticFull).toMatchObject({ profile: 'full', maxTokens: 1200 })
  const smart = automaticAnswerRequest(snap, settings, turn, [turn])
  expect(smart).toMatchObject({ model: 'nudge', profile: 'smart', effort: 'low', maxTokens: 500 })
})

it('audience prompts request one question and use their bounded profile', () => {
  const req = manualRequest(snap, settings, { meetingId: 1, kind: 'audience' })
  expect(req).toMatchObject({ maxTokens: 200, effort: 'low', timeoutMs: 25000 })
  expect(req.userContent).toContain('exactly one short, speakable question')
  expect(req.userContent).toContain('<meeting-context>\ncorrection')
  expect(req.userContent).not.toMatch(/slide|current-visit/i)
})

it('preserves manual admission ordering and outcomes', () => {
  const admitted = vi.fn()
  const start = vi.fn(() => ({ id: 1, done: Promise.resolve('done' as const), cancel: vi.fn() }))
  const deps: ManualAdmissionDeps = {
    canStart: () => true,
    settings: () => settings,
    detailSource: vi.fn(),
    existingDetail: vi.fn(),
    admitted,
    start,
  }

  expect(
    admitManual({ ...deps, canStart: () => false }, null, { meetingId: 2, kind: 'audience' }),
  ).toMatchObject({ accepted: false, reason: 'busy' })
  expect(() => admitManual(deps, snap, { meetingId: 2, kind: 'typed', text: 'wrong' })).toThrow(
    'no longer active',
  )
  expect(admitManual(deps, snap, { meetingId: 1, kind: 'audience' })).toMatchObject({
    accepted: false,
    reason: 'no-evidence',
  })
  expect(
    admitManual({ ...deps, settings: () => ({ ...settings, anthropicApiKey: '' }) }, snap, {
      meetingId: 1,
      kind: 'typed',
      text: 'unavailable',
    }),
  ).toMatchObject({ accepted: false, reason: 'unavailable' })
  expect(admitManual(deps, snap, { meetingId: 1, kind: 'typed', text: 'go' })).toEqual({
    accepted: true,
  })
  expect(admitted).toHaveBeenCalledOnce()
  expect(start).toHaveBeenCalledOnce()
})

const manualDeps = (over: Partial<ManualAdmissionDeps> = {}): ManualAdmissionDeps => ({
  canStart: () => true,
  settings: () => settings,
  detailSource: vi.fn(),
  existingDetail: vi.fn(),
  admitted: vi.fn(),
  start: vi.fn(() => ({ id: 1, done: Promise.resolve('done' as const), cancel: vi.fn() })),
  ...over,
})
const EVIDENCE = '\n\nHistorical same-job evidence\n[transcript: Kickoff · 2026-11-01 · 0:30]\nx'

it('a typed request waits for its past-meeting evidence, then starts with it and records it', () => {
  let dispatch: (evidence: string) => void = () => undefined
  const typedEvidence = vi.fn(
    (_text: string, d: (evidence: string, start: ManualAdmissionDeps['start']) => void) => {
      dispatch = (evidence) => d(evidence, deps.start)
      return true
    },
  )
  const deps = manualDeps({ typedEvidence })
  expect(admitManual(deps, snap, { meetingId: 1, kind: 'typed', text: 'about AS9' })).toEqual({
    accepted: true,
  })
  expect(typedEvidence).toHaveBeenCalledWith('about AS9', expect.any(Function), undefined)
  expect(deps.start).not.toHaveBeenCalled()
  dispatch(EVIDENCE)
  const req = vi.mocked(deps.start).mock.calls[0][0]
  expect(req.userContent).toContain(EVIDENCE)
  expect(req.sourcePull!.pastMeetings).toEqual(['[transcript: Kickoff · 2026-11-01 · 0:30]'])
})
it('a typed request starts at once when nothing is searched, and other kinds never search', () => {
  const deps = manualDeps({ typedEvidence: vi.fn(() => false) })
  admitManual(deps, snap, { meetingId: 1, kind: 'typed', text: 'go' })
  expect(deps.start).toHaveBeenCalledOnce()
  expect(vi.mocked(deps.start).mock.calls[0][0].sourcePull!.pastMeetings).toEqual([])
  const other = manualDeps({ typedEvidence: vi.fn(() => true) })
  admitManual(other, snap, { meetingId: 1, kind: 'audience' })
  expect(other.typedEvidence).not.toHaveBeenCalled()
})
it('More detail never retrieves again', () => {
  const source: SuggestionGroundingRow = {
    id: 9,
    meetingId: 1,
    tMs: 0,
    trigger: 'hotkey',
    purpose: 'answer',
    manualKind: 'typed',
    text: 'old answer',
    system: 'job',
    cacheableContext: '',
    promptWindow: 'old prompt',
    groundingContextId: 4,
    contextRevision: 1,
  }
  const deps = manualDeps({ typedEvidence: vi.fn(() => true), detailSource: () => source })
  admitManual(deps, snap, { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 })
  expect(deps.typedEvidence).not.toHaveBeenCalled()
  expect(deps.start).toHaveBeenCalledOnce()
})
it('typed requests carry current steering; More detail replays without it', () => {
  const steered: AssistSnapshot = { ...snap, steering: { revision: 3, block: 'STEER' } }
  const typed = manualRequest(steered, settings, { meetingId: 1, kind: 'typed', text: 'Ask' })
  expect(typed).toMatchObject({ steeringRevision: 3, privateInput: { lead: 'STEER' } })
  const source: SuggestionGroundingRow = {
    id: 9,
    meetingId: 1,
    tMs: 0,
    trigger: 'hotkey',
    purpose: 'answer',
    text: 'old answer',
    system: 'job',
    cacheableContext: '',
    promptWindow: 'old prompt',
    groundingContextId: 4,
    contextRevision: 1,
  }
  const detail = manualRequest(
    steered,
    settings,
    { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
    source,
  )
  expect(detail.steeringRevision).toBeUndefined()
  expect(detail.privateInput).toBeUndefined()
})

it('More detail on a screen answer asks for a new capture; on an attachment answer, for the image again', () => {
  const detailOf = (manualKind: 'capture' | 'attachment'): string => {
    const source: SuggestionGroundingRow = {
      id: 9,
      meetingId: 1,
      tMs: 0,
      trigger: 'hotkey',
      purpose: 'answer',
      manualKind,
      text: 'old answer',
      system: 'job',
      cacheableContext: '',
      promptWindow: 'old prompt',
      groundingContextId: 4,
      contextRevision: 1,
    }
    return manualRequest(
      snap,
      settings,
      { meetingId: 1, kind: 'detail', sourceSuggestionId: 9 },
      source,
    ).userContent
  }
  expect(detailOf('capture')).toContain('capture the screen again')
  expect(detailOf('capture')).not.toContain('attach it again')
  expect(detailOf('attachment')).toContain('attach it again')
  expect(detailOf('attachment')).not.toContain('capture the screen again')
})
