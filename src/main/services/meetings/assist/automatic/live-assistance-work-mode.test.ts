import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { otherTurn, setup } from './live-assistance-harness'

// Work mode changes the prompt wording only (DECISIONS 2026-12-01): the real coordinator still
// admits me/room, turns down a question put to someone else unless Answer every question is on,
// promotes the speculation unchanged, and Answer now still answers.

vi.mock('../../observation/diagnostics', () => ({ observeAssistance: vi.fn() }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
})
afterEach(() => vi.useRealTimers())

const work = (): ReturnType<typeof setup> => setup({}, { speculate: true, assistanceMode: 'work' })

it.each(['me', 'room'] as const)(
  'promotes the work-mode speculation for a question to %s',
  async (addressee) => {
    const t = work()
    await otherTurn(t.assist, 'Agentic or deterministic for the mapping?', 0, 1_000)
    expect(t.generations[0].req.userContent).toContain("offer Me's own view")
    t.generations[0].d.resolve('**Deterministic for v1; agentic only for the unmappable tail.**')
    await t.classify(0, { status: 'classified', kind: 'question', addressee })
    expect(t.generations).toHaveLength(1) // the speculation was published, no second call
    expect(t.stored).toHaveLength(1)
  },
)

it('turns down a question put to someone else by default', async () => {
  const t = work()
  await otherTurn(t.assist, 'Sarah, who provides the feedback?', 0, 1_000)
  await t.classify(0, { status: 'classified', kind: 'question', addressee: 'other' })
  await vi.advanceTimersByTimeAsync(0)
  expect(t.stored).toEqual([])
  expect(t.events).toEqual([])
})

it('answers it as reference help when Answer every question is on', async () => {
  const t = work()
  t.assist.setAnswerEveryQuestion(true)
  await otherTurn(t.assist, 'Sarah, who provides the feedback?', 0, 1_000)
  await t.classify(0, { status: 'classified', kind: 'question', addressee: 'other' })
  expect(t.generations).toHaveLength(2) // speculation discarded for the reference prompt
  expect(t.generations[1].req.userContent).toContain('give the owner reference help')
  expect(t.generations[1].req.userContent).toContain('never a reply in that participant’s voice')
})

it('Answer now still runs a non-silent request', async () => {
  const t = setup({}, { assistanceMode: 'work' })
  t.window.push({ speaker: 1, isUser: false, text: 'So the agent maps feedback to fields.' })
  t.assist.answerNow()
  await vi.advanceTimersByTimeAsync(30)
  expect(t.generations).toHaveLength(1)
  expect(t.generations[0].req.userContent).toContain(
    "Give the user's contribution to the current moment",
  )
  expect(t.generations[0].req.userContent).not.toContain('output exactly <none>')
})
