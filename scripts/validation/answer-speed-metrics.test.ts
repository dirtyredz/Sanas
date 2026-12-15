import { expect, it } from 'vitest'
import { distribution } from '../../src/main/services/meetings/assist/latency/latency-summary'
import {
  baselineFrom,
  chatSliceCNote,
  endedSince,
  median,
  parseLatencyLines,
  pickMeetings,
  renderReport,
  summarizeMeeting,
  verdict,
  // @ts-expect-error standalone Node tool has no declaration file
} from './answer-speed-metrics.mjs'

const manual = (ms: number, extra: Record<string, unknown> = {}) => ({
  kind: 'run',
  path: 'manual',
  purpose: 'answer',
  outcome: 'done',
  requestToFirstReadableMs: ms,
  ...extra,
})

it('shares the in-app median and p90 rules', () => {
  const values = [1770, 4402, 4624, undefined, 10720]
  expect(distribution(values)).toMatchObject({ n: 4 })
  expect(median(values)).toBe(distribution(values).median)
})

it('recomputes the meeting 83 baseline: 12 manual answers give 6153 ms, not the reported 6700', () => {
  const ms = [4402, 5099, 4943, 1770, 7623, 4624, 9382, 6654, 8409, 7790, 5652, 10720]
  const b = baselineFrom([...ms.map((m) => manual(m)), manual(9999, { outcome: 'discarded' })])
  expect(b).toMatchObject({ n: 12, median: 6153, p90: 9382, deltaVsReportedMs: -547 })
})

it('groups by request kind, ignores non-done and non-manual runs, sums usage', () => {
  const s = summarizeMeeting([
    manual(1000, {
      requestKind: 'chat',
      firstTextToFirstReadableMs: 300,
      usage: { inputCount: 10, outputCount: 2, partial: false },
    }),
    manual(3000, { requestKind: 'chat', usage: { inputCount: 5, partial: true } }),
    manual(500, { requestKind: 'answer-now' }),
    manual(7000, { requestKind: 'chat', outcome: 'cancelled' }),
    { kind: 'run', path: 'next-point', outcome: 'done', requestToFirstReadableMs: 1200 },
  ])
  expect(s.manual.byKind.chat.askToFirstReadable).toEqual({ n: 2, median: 2000, p90: 3000 })
  expect(s.manual.byKind['answer-now'].askToFirstReadable.n).toBe(1)
  expect(s.manual.pooled.n).toBe(3)
  expect(s.nextPoint.median).toBe(1200)
  expect(s.usage).toMatchObject({ input: 15, output: 2, partial: 1, missing: 3 })
})

it('verdicts: INCONCLUSIVE under 5 samples, PASS below baseline, FAIL otherwise or on error', () => {
  const base = { median: 6153 }
  const run = (ms: number[], extra: object[] = []) =>
    summarizeMeeting([...ms.map((m) => manual(m)), ...extra])
  expect(verdict(run([100, 200, 300, 400]), base).result).toBe('INCONCLUSIVE')
  expect(verdict(run([100, 200, 300, 400, 500]), base).result).toBe('PASS')
  expect(verdict(run([7000, 7000, 7000, 7000, 7000]), base).result).toBe('FAIL')
  expect(
    verdict(run([100, 200, 300, 400, 500], [manual(1, { outcome: 'error' })]), base).result,
  ).toBe('FAIL')
})

it('counts only ended meetings started after the install (UTC text compare)', () => {
  const rows = [
    { id: 84, started_at: '2026-12-15 17:33:47', ended_at: '2026-12-15 18:11:00' },
    { id: 85, started_at: '2026-12-15 19:00:00', ended_at: null },
    { id: 86, started_at: '2026-12-15 20:00:00', ended_at: '2026-12-15 20:30:00' },
  ]
  expect(endedSince(rows).map((r: { id: number }) => r.id)).toEqual([86])
})

it('picks the newest ended post-install meeting, or all of them when pooling', () => {
  const rows = [
    { id: 86, started_at: '2026-12-15 20:00:00', ended_at: '2026-12-15 20:30:00' },
    { id: 87, started_at: '2026-12-15 21:00:00', ended_at: '2026-12-15 21:30:00' },
    { id: 88, started_at: '2026-12-15 22:00:00', ended_at: null },
  ]
  const ids = (m: { id: number }[]) => m.map((r) => r.id)
  expect(ids(pickMeetings(rows))).toEqual([87])
  expect(ids(pickMeetings(rows, undefined, true))).toEqual([86, 87])
  expect(pickMeetings([rows[2]])).toEqual([])
})

it('parses latency log lines, skips truncated ones, and flags slice C on slow chat framing', () => {
  const text = `[t] [WARN] [sanas] latency ${JSON.stringify(manual(5))}\n[t] [sanas] latency {"kind":\nnoise`
  expect(parseLatencyLines(text)).toHaveLength(1)
  const s = summarizeMeeting([
    manual(3000, { requestKind: 'chat', firstTextToFirstReadableMs: 2500 }),
  ])
  expect(chatSliceCNote(s)).toContain('IS needed')
  expect(
    renderReport({
      meetings: [],
      summary: s,
      baseline: baselineFrom([]),
      result: verdict(s, baselineFrom([])),
    }),
  ).toContain('INCONCLUSIVE')
})
