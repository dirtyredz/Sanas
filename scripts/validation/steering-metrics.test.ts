import { describe, expect, it } from 'vitest'
import {
  evaluateContinuing,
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

describe('formatMarkdown', () => {
  it('renders runs, verdicts and the baseline', () => {
    const steering = evaluateSteering(good)
    const continuing = evaluateContinuing({
      chipShown: [true],
      clear: { chipGone: true, goneMs: 5, staysGone: true },
      expiry: null,
      newMeeting: null,
    })
    const md = formatMarkdown({
      startedAt: 't',
      runs: good,
      steering,
      continuing,
      pass: true,
      layout: { primaryPanes: 2, transcriptSurfaces: 0, navigationReturnsToTyping: true },
    })
    expect(md).toContain('| 2 | 60 ms | 2900 ms | yes |')
    expect(md).toContain('capability absent')
    expect(md).toContain('Overall: **PASS**')
    expect(md).toContain('Not run: expiry, newMeeting')
  })
})
