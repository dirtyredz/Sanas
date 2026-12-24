vi.mock('../../../paths/out-path', () => ({ outPath: (...s: string[]) => s.join('/') }))
vi.mock('../../../db/index', () => ({
  getDb: () => {
    throw new Error('db not available in this test')
  },
}))
vi.mock('../../../db/repos/job/memory/approved', () => ({
  getApprovedMemory: () => ({ text: '' }),
  ordinaryJob: () => false,
}))
vi.mock('../../../db/repos/meeting/meetings', () => ({
  getMeeting: () => ({ practice: true, title: 'Demo', jobId: 1, startedAt: 'today' }),
}))
vi.mock('../../../db/repos/transcript/segments', () => ({ listSegments: () => [] }))
vi.mock('../../../db/repos/meeting/meeting-presentation', () => ({
  getPresentationHistory: () => ({ events: [] }),
}))
vi.mock('electron', () => ({
  dialog: { showSaveDialog: async () => ({ canceled: false, filePath: 'out.md' }) },
}))
vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  writeFileSync: (_path: string, text: string) => f.exports.push(text),
}))
import { afterEach, expect, it, vi } from 'vitest'
import type { AssistRequest } from '../../assistant/types'
import { ATTACHMENT_DEFAULT_REQUEST, type ChatEvent } from '@shared/live-controls/chat'
import type { SuggestionEvent } from '@shared/types'
import type { ChatMessageRow } from '../../../db/repos/meeting/meeting-chat-messages'
import type { StoredSuggestion } from './suggestion/suggestion-runner'
const f = vi.hoisted(() => ({
  requests: [] as AssistRequest[],
  /** One script per provider call: the deltas it streams, or an error it throws after them. */
  scripts: [] as { deltas: string[]; fail?: string; gate?: Promise<void> }[],
  liveId: 1,
  stored: [] as StoredSuggestion[],
  broadcasts: [] as { channel: string; payload: unknown }[],
  exports: [] as string[],
  chatRows: [] as ChatMessageRow[],
}))
vi.mock('../../../config/settings', () => ({
  loadSettings: () => ({
    anthropicApiKey: 'key',
    whisperMode: 'smart',
    coachWhileTalking: false,
    answerModel: 'answer-model',
    nudgeModel: 'nudge-model',
  }),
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
vi.mock('../../../db/repos/job/glossary', () => ({ listGlossary: () => [] }))
vi.mock('../../../db/repos/meeting/meeting-context', () => ({
  getMeetingContext: () => ({ meetingId: 1, revision: 0, text: '' }),
}))
vi.mock('../../../db/repos/suggestion/suggestion-grounding', () => ({
  saveMeetingGrounding: () => 1,
  detailSource: vi.fn(),
  existingDetail: () => undefined,
}))
vi.mock('../../../db/repos/suggestion/suggestions', () => ({
  insertSuggestion: (s: StoredSuggestion) => f.stored.push(s),
  listSuggestions: () => f.stored.map((s, i) => ({ ...s, id: i + 1 })),
}))
vi.mock('../../../db/repos/meeting/meeting-chat-messages', () => ({
  insertChatMessage: (meetingId: number, row: object) =>
    f.chatRows.push({ ...row, meetingId } as ChatMessageRow & { meetingId: number }),
  listChatMessages: (meetingId: number) =>
    f.chatRows.filter((r) => (r as { meetingId?: number }).meetingId === meetingId),
}))
vi.mock('../../../db/repos/transcript/speakers', () => ({ speakerNameMap: () => new Map() }))
vi.mock('../../../windows/broadcast', () => ({
  broadcast: (channel: string, payload: unknown) => f.broadcasts.push({ channel, payload }),
}))
vi.mock('../status/live-meeting', () => ({
  liveMeetingId: () => f.liveId,
  isLiveMeeting: () => true,
}))
vi.mock('../status/post-processing', () => ({
  markPostProcessing: vi.fn(),
  clearPostProcessing: vi.fn(),
}))
vi.mock('../../assistant/provider/claude', () => ({
  claudeProvider: {
    complete: async (req: AssistRequest) => {
      f.requests.push(req)
      const script = f.scripts.shift() ?? { deltas: ['**ok**'] }
      for (const delta of script.deltas) {
        await Promise.resolve()
        req.onDelta?.(delta)
        if (delta === script.deltas[0]) await script.gate
      }
      if (script.fail) throw new Error(script.fail)
      return script.deltas.join('')
    },
  },
}))
vi.mock('@shared/ipc', () => ({ IPC: { SuggestionEvent: 'suggestion' } }))
import { LiveSession } from './live-session'
import { CaptureRequests } from './manual/capture-requests'
import { CaptureDrafts } from './manual/capture-drafts'
import { exportMeetingMarkdown } from '../records/export'

// Agent Chat through the real LiveSession, runner and parser with a scripted provider: one
// call per Send, the suggestion as an ordinary card, the reply into the thread, and nothing
// private in what is stored.

const MESSAGE = 'They sound worried about cost; steer me toward the pilot price.'
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

function started(): { session: LiveSession; events: ChatEvent[] } {
  const session = new LiveSession(() => 100)
  session.begin(1)
  const events: ChatEvent[] = []
  session.chat.subscribe((event) => events.push(event))
  return { session, events }
}

const suggestionEvents = (): SuggestionEvent[] =>
  f.broadcasts.filter((b) => b.channel === 'suggestion').map((b) => b.payload as SuggestionEvent)

afterEach(() => {
  f.requests.length = 0
  f.scripts.length = 0
  f.stored.length = 0
  f.broadcasts.length = 0
  f.exports.length = 0
  f.chatRows.length = 0
  f.liveId = 1
})

it('a Send with an attached screen: question and steering reach the provider, never the stored row or export', async () => {
  const { session } = started()
  const PHRASE = 'kumquat-attached-91'
  const INSTRUCTION = 'persimmon-instruction-47'
  const PIN = 'quince-pin-58'
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nok'] })
  session.sendChat(1, INSTRUCTION)
  await flush()
  session.chat.addPin(1, PIN)
  f.requests.length = 0
  f.stored.length = 0
  f.broadcasts.length = 0
  const drafts = new CaptureDrafts(() => 'draft-1')
  const captures = new CaptureRequests({
    serialize: (fn) => fn(),
    liveMeetingId: () => 1,
    canRequest: () => session.canRequest(),
    apiKeySet: () => true,
    target: () => null,
    acquire: async () => {
      throw new Error('not used')
    },
    request: (input) => session.request(input),
    status: () => undefined,
    drafts,
  })
  const image = { mediaType: 'image/png' as const, base64: 'eA==' }
  const draft = drafts.put(1, image, {
    thumbnail: '',
    source: 'screen',
    label: 'Display 1',
    width: 1,
    height: 1,
  })
  f.scripts.push({ deltas: ['**The build failed on step 3.**'] })
  expect(
    captures.sendWithDraft(
      { meetingId: 1, kind: 'typed', text: `why does ${PHRASE} fail?` },
      draft.token,
    ),
  ).toEqual({ accepted: true })
  await flush()

  expect(f.requests).toHaveLength(1)
  expect(f.requests[0].userContent).toContain(PHRASE)
  expect(f.requests[0].userContent).toContain(INSTRUCTION)
  expect(f.requests[0].userContent).toContain(PIN)
  expect(f.requests[0].image).toEqual(image)
  expect(f.stored).toHaveLength(1)
  expect(f.stored[0]).toMatchObject({
    manualKind: 'capture',
    text: '**The build failed on step 3.**',
  })
  for (const secret of [PHRASE, INSTRUCTION, PIN]) {
    expect(JSON.stringify(f.stored)).not.toContain(secret)
    expect(JSON.stringify(suggestionEvents())).not.toContain(secret)
  }

  await exportMeetingMarkdown(1)
  expect(f.exports).toHaveLength(1)
  expect(f.exports[0]).toContain('The build failed on step 3.')
  // the chat message itself is kept with the meeting (DECISIONS 2026-12-15); pins are not
  expect(f.exports[0]).toContain(INSTRUCTION)
  for (const secret of [PHRASE, PIN]) expect(f.exports[0]).not.toContain(secret)
  // exactly the chat message, once: no steering block, no private attached-question text
  expect(f.exports[0].split(INSTRUCTION)).toHaveLength(2)
  for (const hidden of ['<owner-steering>', '<instruction>', '<pinned-notes>', 'eA=='])
    expect(f.exports[0]).not.toContain(hidden)
  expect(JSON.stringify(f.chatRows)).not.toContain(PHRASE)
  expect(JSON.stringify(f.chatRows)).not.toContain(PIN)
  session.assistance.halt()
})

it('a chat Send with an image: one call carries it, a later turn never does, nothing private kept', async () => {
  const { session } = started()
  const PHRASE = 'persimmon-chat-77'
  const BASE64 = 'UNIQUEIMAGEBYTES123'
  const attachment = {
    image: { mediaType: 'image/png' as const, base64: BASE64 },
    source: 'window' as const,
    label: 'Build log',
  }
  f.scripts.push({ deltas: ['**Step 3 timed out.**\n<<<REPLY>>>\nThe log shows a timeout.'] })
  expect(session.sendChat(1, `what broke in ${PHRASE}?`, attachment)).toMatchObject({
    accepted: true,
  })
  await flush()
  expect(f.requests).toHaveLength(1)
  expect(f.requests[0]).toMatchObject({ image: attachment.image, maxRetries: 0 })
  expect(f.requests[0].userContent).toContain(PHRASE)
  expect(session.chat.snapshot(1).turns[0].attachment).toEqual({
    source: 'window',
    label: 'Build log',
  })
  expect(f.stored[0].manualKind).toBe('capture') // a window grab stays a screen answer

  f.scripts.push({ deltas: ['**B**\n<<<REPLY>>>\nsecond'] })
  session.sendChat(1, 'and now?')
  await flush()
  session.request({ meetingId: 1, kind: 'typed', text: 'next?' })
  await flush()
  expect(f.requests).toHaveLength(3)
  for (const later of f.requests.slice(1)) {
    expect(later.image).toBeUndefined()
    expect(JSON.stringify(later)).not.toContain(BASE64)
  }

  const durable = JSON.stringify([f.stored, suggestionEvents()])
  expect(durable).not.toContain(PHRASE)
  expect(durable).not.toContain(BASE64)
  expect(durable).not.toContain('Build log')
  await exportMeetingMarkdown(1)
  expect(f.exports[0]).not.toContain(BASE64)
  for (const hidden of ['<owner-steering>', '<instruction>'])
    expect(f.exports[0]).not.toContain(hidden)
  expect(JSON.stringify(f.chatRows)).not.toContain(BASE64)
  expect(f.chatRows.map((r) => [r.role, r.text, r.attachment])).toEqual([
    ['owner', `what broke in ${PHRASE}?`, { source: 'window', label: 'Build log' }],
    ['agent', 'The log shows a timeout.', undefined],
    ['owner', 'and now?', undefined],
    ['agent', 'second', undefined],
  ])
  expect(f.exports[0]).toContain('## Agent Chat')
  expect(f.exports[0]).toContain(`what broke in ${PHRASE}?`)
  expect(f.exports[0]).toContain('The log shows a timeout.')
  session.assistance.halt()
})

it.each(['file', 'clipboard'] as const)(
  'a chat Send with a %s image is an attachment answer, not a screen answer',
  async (source) => {
    const { session } = started()
    f.scripts.push({ deltas: ['**Looks like a chart.**\n<<<REPLY>>>\nA chart.'] })
    const image = { mediaType: 'image/png' as const, base64: 'eA==' }
    session.sendChat(1, 'what is this?', { image, source, label: 'chart.png' })
    await flush()
    expect(f.stored[0].manualKind).toBe('attachment')
    expect(suggestionEvents().at(-1)).toMatchObject({ kind: 'done', manualKind: 'attachment' })
    session.assistance.halt()
  },
)

it('an image sent with no text asks the default question and steers nothing later', async () => {
  const { session } = started()
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nfirst'] })
  session.sendChat(1, 'keep it short')
  await flush()
  const revision = session.chat.snapshot(1).steering.revision
  f.scripts.push({ deltas: ['**B**\n<<<REPLY>>>\nabout the image'] })
  const image = { mediaType: 'image/png' as const, base64: 'eA==' }
  session.sendChat(1, '  ', { image, source: 'clipboard', label: 'Pasted image' })
  await flush()
  expect(f.requests[1].userContent).toContain(ATTACHMENT_DEFAULT_REQUEST)
  expect(f.requests[1].userContent).toContain('keep it short') // runs under current steering
  const snap = session.chat.snapshot(1)
  expect(snap.turns[1]).toMatchObject({
    ownerText: ATTACHMENT_DEFAULT_REQUEST,
    steeringRevision: revision,
    status: 'done',
  })
  expect(snap.steering.revision).toBe(revision)
  expect(snap.steering.instruction?.text).toBe('keep it short')

  session.request({ meetingId: 1, kind: 'typed', text: 'what next?' })
  await flush()
  expect(f.requests[2].userContent).toContain('keep it short')
  expect(f.requests[2].userContent).not.toContain(ATTACHMENT_DEFAULT_REQUEST)
  session.assistance.halt()
})

it('one Send: one provider call, the suggestion as a card, the reply streamed, nothing private stored', async () => {
  const { session, events } = started()
  f.scripts.push({
    deltas: [
      '**Offer the pilot at $4k**\nAnchor on scope.\n<<<RE',
      'PLY>>>\nI led with',
      ' price.',
    ],
  })
  expect(session.sendChat(1, MESSAGE)).toEqual({ accepted: true, turnId: 1 })
  await flush()

  expect(f.requests).toHaveLength(1)
  const req = f.requests[0]
  expect(req.model).toBe('answer-model')
  expect(req.maxTokens).toBe(2400)
  expect(req.maxRetries).toBe(0)
  expect(req.userContent).toContain(MESSAGE) // the provider sees the message

  const cards = suggestionEvents()
  expect(cards.map((e) => e.kind)).toEqual(['start', 'delta', 'done'])
  expect(cards.at(-1)).toMatchObject({
    text: '**Offer the pilot at $4k**\nAnchor on scope.',
    chatTurnId: 1,
    steeringRevision: 1,
    manualKind: 'typed',
  })
  expect(cards.map((e) => e.text).join('')).not.toContain('<<<')

  expect(f.stored).toHaveLength(1)
  expect(f.stored[0].text).toBe('**Offer the pilot at $4k**\nAnchor on scope.')
  expect(f.stored[0].requestText).toBeUndefined()
  expect(JSON.stringify(f.stored[0])).not.toContain('pilot price')
  expect(JSON.stringify(f.stored[0])).not.toContain('<<<REPLY>>>')

  const replies = events.filter((e) => e.kind === 'reply-delta').map((e) => e.text)
  expect(replies.join('')).toBe('I led with price.')
  const turn = session.chat.snapshot(1).turns[0]
  expect(turn).toMatchObject({
    ownerText: MESSAGE,
    reply: 'I led with price.',
    status: 'done',
    suggestionId: cards[0].suggestionId,
    steeringRevision: 1,
  })
  expect(session.chat.snapshot(1).steering.instruction?.text).toBe(MESSAGE)
  session.assistance.halt()
})

it('later requests carry the steering block; the chat exchange feeds only the next chat', async () => {
  const { session } = started()
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nfirst reply'] })
  session.sendChat(1, 'keep answers under 20 words')
  await flush()
  session.request({ meetingId: 1, kind: 'typed', text: 'what next?' })
  await flush()
  expect(f.requests[1].userContent).toContain('keep answers under 20 words')
  expect(f.requests[1].userContent).toContain('<owner-steering>')
  expect(f.requests[1].userContent).not.toContain('first reply')

  f.scripts.push({ deltas: ['**B**\n<<<REPLY>>>\nsecond reply'] })
  session.sendChat(1, 'and now?')
  await flush()
  expect(f.requests[2].userContent).toContain('first reply')
  session.chat.clearSteering(1)
  session.request({ meetingId: 1, kind: 'typed', text: 'anything else?' })
  await flush()
  expect(f.requests[3].userContent).not.toContain('<owner-steering>')
  session.assistance.halt()
})

it('a losing Send changes nothing: no turn, no steering, no extra call', async () => {
  const { session, events } = started()
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nreply'] })
  session.request({ meetingId: 1, kind: 'typed', text: 'hold the lane' })
  const before = session.chat.snapshot(1)
  expect(session.sendChat(1, MESSAGE)).toMatchObject({ accepted: false, reason: 'busy' })
  expect(session.chat.snapshot(1)).toEqual(before)
  expect(events).toEqual([])
  await flush()
  expect(f.requests).toHaveLength(1)
  expect(session.sendChat(2, MESSAGE)).toMatchObject({ accepted: false, reason: 'unavailable' })
  session.assistance.halt()
})

it('output without the separator stays in the thread: no suggestion text published or stored', async () => {
  const { session, events } = started()
  const UNFRAMED = 'Happy to help: zebra-unframed-7 is my conversational answer.'
  f.scripts.push({ deltas: ['Happy to help: zebra-', 'unframed-7 is my conversational answer.'] })
  session.sendChat(1, MESSAGE)
  await flush()
  expect(f.requests).toHaveLength(1)
  expect(f.stored).toEqual([])
  expect(JSON.stringify(suggestionEvents())).not.toContain('zebra-unframed-7')
  const replies = events.filter((e) => e.kind === 'reply-delta').map((e) => e.text)
  expect(replies.join('')).toBe(UNFRAMED)
  expect(session.chat.snapshot(1).turns[0]).toMatchObject({
    status: 'partial',
    reply: UNFRAMED,
    notice: expect.stringMatching(/no suggestion/),
  })
  session.assistance.halt()
})

it('a reply with no suggestion is partial: nothing stored, the reply kept, no second call', async () => {
  const { session } = started()
  f.scripts.push({ deltas: ['<<<REPLY>>>\nonly a reply'] })
  session.sendChat(1, MESSAGE)
  await flush()
  expect(f.requests).toHaveLength(1)
  expect(f.stored).toEqual([])
  expect(session.chat.snapshot(1).turns[0]).toMatchObject({
    status: 'partial',
    reply: 'only a reply',
  })
  session.assistance.halt()
})

it('a reply quoting the separator inline (split across chunks) never becomes a suggestion', async () => {
  const { session, events } = started()
  const private1 = 'Between us, the budget is soft. '
  f.scripts.push({
    deltas: [private1 + 'You could type <<<RE', 'PLY>>> to split, but I would not.'],
  })
  session.sendChat(1, MESSAGE)
  await flush()
  expect(f.stored).toEqual([])
  expect(
    suggestionEvents()
      .map((e) => e.text ?? '')
      .join(''),
  ).not.toContain('budget')
  expect(JSON.stringify(f.broadcasts)).not.toContain('budget')
  const turn = session.chat.snapshot(1).turns[0]
  expect(turn.reply).toContain('the budget is soft')
  expect(turn.reply).toContain('<<<REPLY>>>')
  expect(suggestionEvents().filter((e) => e.kind === 'delta' || e.kind === 'done')).toEqual([])
  expect(
    events
      .filter((e) => e.kind === 'reply-delta')
      .map((e) => e.text)
      .join(''),
  ).toContain('the budget is soft')
  session.assistance.halt()
})

it('a provider failure ends the turn failed, or partial when reply text already arrived', async () => {
  const { session } = started()
  f.scripts.push({ deltas: [], fail: 'overloaded' })
  session.sendChat(1, MESSAGE)
  await flush()
  expect(session.chat.snapshot(1).turns[0]).toMatchObject({
    status: 'failed',
    notice: 'Could not get an answer — try again.',
  })

  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nhalf a'], fail: 'connection lost' })
  session.sendChat(1, 'again')
  await flush()
  expect(f.requests).toHaveLength(2)
  expect(session.chat.snapshot(1).turns[1]).toMatchObject({
    status: 'partial',
    reply: 'half a',
    notice: 'The reply was cut off: Could not get an answer — try again.',
  })
  expect(f.stored).toEqual([])
  session.assistance.halt()
})

it('ending the meeting clears the chat and its steering; a new meeting starts empty', async () => {
  const { session, events } = started()
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\nreply'] })
  session.sendChat(1, MESSAGE)
  await flush()
  session.chat.addPin(1, 'pinned')
  session.endChat()
  expect(events.at(-1)).toMatchObject({ kind: 'reset', meetingId: 1 })
  expect(() => session.chat.snapshot(1)).toThrow()
  session.begin(1)
  expect(session.chat.snapshot(1)).toMatchObject({
    turns: [],
    steering: { instruction: null, pins: [] },
  })
  session.request({ meetingId: 1, kind: 'typed', text: 'fresh' })
  await flush()
  expect(f.requests.at(-1)!.userContent).not.toContain('<owner-steering>')
  session.assistance.halt()
})

it('a late reply from a stopped meeting is neither stored under nor exported with the next meeting', async () => {
  const { session } = started()
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  f.scripts.push({ deltas: ['**A**\n<<<REPLY>>>\npartial of A', ' and the late rest'], gate })
  session.sendChat(1, 'question in meeting A')
  await flush()
  session.endChat()
  f.liveId = 2
  session.begin(1)
  release()
  await flush()
  await flush()

  const rows = (id: number): string[] =>
    f.chatRows
      .filter((r) => (r as { meetingId?: number }).meetingId === id)
      .map((r) => `${r.role}:${r.text}`)
  expect(rows(1)).toEqual(['owner:question in meeting A', 'agent:partial of A'])
  expect(rows(2)).toEqual([])
  await exportMeetingMarkdown(2)
  expect(f.exports.at(-1)).not.toContain('partial of A')
  expect(f.exports.at(-1)).not.toContain('late rest')
  session.assistance.halt()
})
