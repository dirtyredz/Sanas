import { describe, expect, it } from 'vitest'
import {
  evaluateContinuing,
  evaluateOverall,
  evaluateSteering,
  formatMarkdown,
  median,
} from './steering-metrics.mjs'

const good = [
  { pendingAckMs: 40, firstSuggestionMs: 2100, replyOk: true },
  { pendingAckMs: 60, firstSuggestionMs: 2900, replyOk: true },
  { pendingAckMs: 50, firstSuggestionMs: 2500, replyOk: true },
]

describe('median', () => {
  it('handles odd, even, empty and non-finite input', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNull()
    expect(median([null, 5, Number.NaN])).toBe(5)
  })
})

describe('evaluateSteering', () => {
  it('passes when all targets are met', () => {
    const r = evaluateSteering(good)
    expect(r.medianFirstSuggestionMs).toBe(2500)
    expect(r.pass).toBe(true)
  })
  it('fails on a slow median, slow ack or a missing paired reply', () => {
    expect(
      evaluateSteering(good.map((g) => ({ ...g, firstSuggestionMs: 3500 }))).checks
        .medianFirstSuggestion,
    ).toBe(false)
    expect(
      evaluateSteering([{ ...good[0], pendingAckMs: 151 }, good[1], good[2]]).checks.pendingAck,
    ).toBe(false)
    expect(
      evaluateSteering([{ ...good[0], replyOk: false }, good[1], good[2]]).checks.pairedReplies,
    ).toBe(false)
  })
  it('counts answers timed against distinct ids and reports the 2 s goal outside the verdict', () => {
    const ids = good.map((g, i) => ({ ...g, answerId: 10 + i }))
    const r = evaluateSteering(ids)
    expect(r).toMatchObject({ correlatedAnswers: 3, meetsSpeedGoal: false, pass: true })
    const dup = evaluateSteering([
      ids[0],
      { ...ids[1], answerId: 10 },
      { ...ids[2], answerId: null },
    ])
    expect(dup.correlatedAnswers).toBe(1)
    const fast = evaluateSteering(ids.map((g) => ({ ...g, firstSuggestionMs: 1500 })))
    expect(fast.meetsSpeedGoal).toBe(true)
    expect(Object.keys(fast.checks)).toEqual([
      'medianFirstSuggestion',
      'pendingAck',
      'pairedReplies',
    ])
  })
  it('fails when a stage never happened', () => {
    const r = evaluateSteering([
      { pendingAckMs: null, firstSuggestionMs: null, replyOk: false },
      good[1],
      good[2],
    ])
    expect(r.checks.pendingAck).toBe(false)
    expect(r.pass).toBe(false)
  })
})

describe('evaluateContinuing', () => {
  const clear = { chipGone: true, goneMs: 80, staysGone: true }
  it('passes with clear, expiry near 120 s and a clean new meeting', () => {
    const r = evaluateContinuing({
      chipShown: [true, true],
      clear,
      expiry: { chipGone: true, elapsedMs: 121_000, staysGone: true },
      newMeeting: { chipAbsent: true },
    })
    expect(r.pass).toBe(true)
    expect(r.skipped).toEqual([])
  })
  it('counts stale instructions and lists skipped sections', () => {
    const r = evaluateContinuing({
      chipShown: [true],
      clear: { ...clear, staysGone: false },
      expiry: null,
      newMeeting: null,
    })
    expect(r.pass).toBe(false)
    expect(r.staleActiveInstructions).toBe(1)
    expect(r.skipped).toEqual(['expiry', 'newMeeting'])
  })
  it('rejects an expiry far from 120 s', () => {
    const r = evaluateContinuing({
      chipShown: [true],
      clear,
      expiry: { chipGone: true, elapsedMs: 60_000, staysGone: true },
      newMeeting: null,
    })
    expect(r.checks.expiryRemovesInstruction).toBe(false)
  })
})

const okCompact = {
  viewport: '280x230',
  primaryPanes: 2,
  transcriptSurfaces: 0,
  actionsReachable: true,
}
const okLayout = {
  primaryPanes: 2,
  transcriptSurfaces: 0,
  navigationReturnsToTyping: true,
  navigationSelectionChanged: true,
  contextAttachment: true,
  compact: okCompact,
}
const okClear = { chipGone: true, goneMs: 5, staysGone: true }
const shot = { arrived: true, ms: 8000, length: 120, screenshot: '09-advice.png' }
const fullAdvice = { afterSteer: shot, afterClear: shot, afterExpiry: shot }
const fullContinuing = () =>
  evaluateContinuing({
    chipShown: [true, true],
    clear: okClear,
    expiry: { chipGone: true, elapsedMs: 121_000, staysGone: true },
    newMeeting: { chipAbsent: true },
  })
const overall = (over: Record<string, unknown> = {}) =>
  evaluateOverall({
    steering: evaluateSteering(good),
    continuing: fullContinuing(),
    layout: okLayout,
    advice: fullAdvice,
    ...over,
  })

describe('evaluateOverall', () => {
  it('passes only with every leg passing and advice evidence captured', () => {
    const r = overall()
    expect(r.verdict).toBe('PASS')
    expect(r.exitCode).toBe(0)
    expect(r.legs.at(-1)?.status).toBe('EVIDENCE CAPTURED (human review)')
  })
  it('fails a layout with zero visible panes or transcript surfaces', () => {
    for (const layout of [
      { ...okLayout, primaryPanes: 0 },
      { ...okLayout, transcriptSurfaces: 1 },
      undefined,
    ]) {
      const r = overall({ layout })
      expect(r.verdict).toBe('FAIL')
      expect(r.exitCode).toBe(2)
    }
  })
  it('fails when return to typing is false, even with every other check positive', () => {
    const r = overall({ layout: { ...okLayout, navigationReturnsToTyping: false } })
    expect(r.verdict).toBe('FAIL')
    expect(r.exitCode).toBe(2)
    expect(r.failed).toEqual(['A answer navigation changes the answer and returns to typing'])
  })
  it('fails a compact reading taken at the wrong size', () => {
    const r = overall({ layout: { ...okLayout, compact: { ...okCompact, viewport: '380x460' } } })
    expect(r.verdict).toBe('FAIL')
  })
  it('does not pass navigation without a verified selection change', () => {
    const noChange = overall({ layout: { ...okLayout, navigationSelectionChanged: false } })
    expect(noChange.verdict).toBe('FAIL')
    for (const navigationSelectionChanged of [null, undefined]) {
      const r = overall({ layout: { ...okLayout, navigationSelectionChanged } })
      expect(r.verdict).toBe('INCOMPLETE')
    }
  })
  it('is INCOMPLETE when context attachment or compact size is unobserved', () => {
    for (const [layout, name] of [
      [{ ...okLayout, contextAttachment: null }, 'A context attachment from the chat pane'],
      [
        { ...okLayout, compact: null },
        'A compact 280x230 size (2 panes, 0 transcript, actions reachable)',
      ],
    ] as const) {
      const r = overall({ layout })
      expect(r.verdict).toBe('INCOMPLETE')
      expect(r.exitCode).toBe(3)
      expect(r.open).toEqual([name])
    }
  })
  it('fails when context attachment fails or the compact size is wrong', () => {
    for (const layout of [
      { ...okLayout, contextAttachment: false },
      { ...okLayout, compact: { ...okCompact, primaryPanes: 1 } },
      { ...okLayout, compact: { ...okCompact, actionsReachable: false } },
    ]) {
      const r = overall({ layout })
      expect(r.verdict).toBe('FAIL')
      expect(r.exitCode).toBe(2)
    }
  })
  it('is INCOMPLETE, never PASS, when expiry or the new meeting was skipped', () => {
    const continuing = evaluateContinuing({
      chipShown: [true],
      clear: okClear,
      expiry: null,
      newMeeting: { chipAbsent: false, notObserved: true },
    })
    const r = overall({ continuing, advice: { afterSteer: shot, afterClear: shot } })
    expect(r.verdict).toBe('INCOMPLETE')
    expect(r.exitCode).toBe(3)
    expect(r.open).toEqual(['expiry auto-clears the chip', 'new meeting starts with no chip'])
  })
  it('is INCOMPLETE when no advice arrived after the steer, and FAIL beats INCOMPLETE', () => {
    const r = overall({ advice: { ...fullAdvice, afterSteer: { arrived: false } } })
    expect(r.verdict).toBe('INCOMPLETE')
    expect(r.open).toContain('steering changes subsequent advice')
    expect(overall({ advice: {}, layout: undefined }).verdict).toBe('FAIL')
  })
  it('fails when a steer reply is missing or the chip persists after Clear', () => {
    const bad = [{ ...good[0], replyOk: false }, good[1], good[2]]
    expect(overall({ steering: evaluateSteering(bad) }).verdict).toBe('FAIL')
    const stale = evaluateContinuing({
      chipShown: [true],
      clear: { ...okClear, staysGone: false },
      expiry: { chipGone: true, elapsedMs: 120_000, staysGone: true },
      newMeeting: { chipAbsent: true },
    })
    expect(overall({ continuing: stale }).verdict).toBe('FAIL')
  })
})

describe('formatMarkdown', () => {
  it('renders runs, legs, the verdict and the baseline', () => {
    const steering = evaluateSteering(good)
    const continuing = evaluateContinuing({
      chipShown: [true],
      clear: okClear,
      expiry: null,
      newMeeting: null,
    })
    const advice = { afterSteer: shot, afterClear: shot }
    const md = formatMarkdown({
      startedAt: 't',
      runs: good,
      steering,
      continuing,
      advice,
      overall: evaluateOverall({ steering, continuing, layout: okLayout, advice }),
      layout: okLayout,
    })
    expect(md).toContain('| 2 | 60 ms | 2900 ms | none | yes |')
    expect(md).toContain('Speed goal (informational, not part of the verdict)')
    expect(md).toContain('capability absent')
    expect(md).toContain('Overall: **INCOMPLETE**')
    expect(md).toContain('expiry auto-clears the chip: SKIPPED')
    expect(md).toContain('needs human review')
    expect(md).toContain('Not run: expiry, newMeeting')
  })
})
