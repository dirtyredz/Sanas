// Pure computation for answer-speed-compare: latency records of one meeting versus the meeting 83
// baseline. No IO; the stage rules mirror src/main/services/meetings/assist/latency/latency-summary.ts
// (whole-ms median, nearest-rank p90, a missing stage is never zero).

export const BASELINE_MEETING_ID = 83
/** Meeting 83 review's reported median (ms) for 12 manual answers; the recompute is authoritative. */
export const REPORTED_BASELINE_MS = 6700
export const TARGET_MS = 2000
export const MIN_SAMPLES = 5
/** Installed v0.1.30 at 12:20 PM CT on 2026-12-15, as the DB's UTC `started_at` text. */
export const INSTALL_UTC = '2026-12-15 18:20:00'

const finite = (x) => Number.isFinite(x)

export function median(values) {
  const v = values.filter(finite).sort((a, b) => a - b)
  if (!v.length) return null
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2)
}

export function distribution(values) {
  const v = values.filter(finite).sort((a, b) => a - b)
  return { n: v.length, median: median(v), p90: v.length ? v[Math.ceil(v.length * 0.9) - 1] : null }
}

export function parseLatencyLines(text) {
  const records = []
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/\[sanas\] latency (\{.*\})/)
    if (!m) continue
    try {
      records.push(JSON.parse(m[1]))
    } catch {
      /* a truncated line is skipped, as summarize.mjs counts but never aborts */
    }
  }
  return records
}

/** Ended meetings that started after the install, oldest first. Times are the DB's UTC text. */
export function endedSince(rows, installUtc = INSTALL_UTC) {
  return rows.filter((r) => r.ended_at && r.started_at > installUtc).sort((a, b) => a.id - b.id)
}

/** The meetings to measure: the newest ended post-install meeting, or all of them when pooling. */
export function pickMeetings(rows, installUtc = INSTALL_UTC, pool = false) {
  const eligible = endedSince(rows, installUtc)
  return pool ? eligible : eligible.slice(-1)
}

const isManual = (r) => r.kind === 'run' && r.path === 'manual' && r.purpose === 'answer'
const isDone = (r) => r.outcome === 'done'
const sumUsage = (runs) => {
  const t = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, missing: 0, partial: 0 }
  for (const r of runs) {
    for (const u of [r.usage, r.classifierUsage]) {
      if (!u) continue
      t.input += u.inputCount ?? 0
      t.output += u.outputCount ?? 0
      t.cacheRead += u.cacheReadCount ?? 0
      t.cacheWrite += u.cacheWriteCount ?? 0
      if (u.partial) t.partial++
    }
    if (!r.usage) t.missing++
  }
  return t
}

/** Everything the report needs from one meeting's records (already filtered to that meeting). */
export function summarizeMeeting(records) {
  const runs = records.filter((r) => r.kind === 'run')
  const manual = runs.filter(isManual)
  const manualDone = manual.filter(isDone)
  const byKind = {}
  for (const k of new Set(manual.map((r) => r.requestKind ?? 'unknown'))) {
    const g = manualDone.filter((r) => (r.requestKind ?? 'unknown') === k)
    byKind[k] = {
      askToFirstReadable: distribution(g.map((r) => r.requestToFirstReadableMs)),
      askToFirstText: distribution(g.map((r) => r.requestToFirstTextMs)),
      firstTextToReadable: distribution(g.map((r) => r.firstTextToFirstReadableMs)),
      requestToSettled: distribution(g.map((r) => r.requestToSettledMs)),
    }
  }
  const nextPoints = runs.filter((r) => r.path === 'next-point' && isDone(r))
  const automatic = runs.filter(
    (r) => r.kind === 'run' && r.classification === 'applies' && isDone(r) && r.path !== 'manual',
  )
  return {
    manual: {
      total: manual.length,
      outcomes: Object.fromEntries(
        [...new Set(manual.map((r) => r.outcome ?? 'unknown'))].map((o) => [
          o,
          manual.filter((r) => (r.outcome ?? 'unknown') === o).length,
        ]),
      ),
      pooled: distribution(manualDone.map((r) => r.requestToFirstReadableMs)),
      byKind,
      redFlags: manual.filter((r) => r.outcome === 'error' || r.outcome === 'timeout').length,
    },
    nextPoint: distribution(nextPoints.map((r) => r.requestToFirstReadableMs)),
    automaticDelivered: {
      closeToFirstReadable: distribution(automatic.map((r) => r.closeToFirstReadableMs)),
    },
    usage: sumUsage(runs),
  }
}

/** The meeting 83 baseline recomputed from its records, reconciled with the reported 6.7 s. */
export function baselineFrom(records) {
  const s = summarizeMeeting(records)
  const d = s.manual.pooled
  return {
    n: d.n,
    median: d.median,
    p90: d.p90,
    reportedMs: REPORTED_BASELINE_MS,
    deltaVsReportedMs: d.median === null ? null : d.median - REPORTED_BASELINE_MS,
  }
}

/** PASS/FAIL/INCONCLUSIVE on pooled manual ask-to-first-readable versus the recomputed baseline. */
export function verdict(summary, baseline) {
  const d = summary.manual.pooled
  if (d.n < MIN_SAMPLES)
    return { result: 'INCONCLUSIVE', reason: `only ${d.n} manual samples (need ${MIN_SAMPLES})` }
  if (baseline.median === null)
    return { result: 'INCONCLUSIVE', reason: 'no meeting 83 baseline in the log' }
  if (summary.manual.redFlags > 0)
    return {
      result: 'FAIL',
      reason: `${summary.manual.redFlags} manual run(s) ended in error or timeout`,
    }
  return d.median < baseline.median
    ? { result: 'PASS', reason: `median ${d.median} ms < baseline ${baseline.median} ms` }
    : {
        result: 'FAIL',
        reason: `median ${d.median} ms is not below baseline ${baseline.median} ms`,
      }
}

const ms = (v) => (v === null || v === undefined ? 'n/a' : `${v} ms`)
const row = (label, d) => `| ${label} | ${d.n} | ${ms(d.median)} | ${ms(d.p90)} |`

export function renderReport({ meetings, summary, baseline, result, installUtc = INSTALL_UTC }) {
  const lines = [
    '# Answer speed: installed app versus meeting 83',
    '',
    `**VERDICT: ${result.result}** (${result.reason})`,
    '',
    `Meetings measured: ${meetings.map((m) => `#${m.id} (${m.started_at} to ${m.ended_at} UTC)`).join(', ') || 'none'}; only meetings started after ${installUtc} UTC (v0.1.30 install) count.`,
    '',
    '## Baseline (meeting 83, v0.1.28, manual answers)',
    '',
    `Recomputed median ${ms(baseline.median)}, p90 ${ms(baseline.p90)} over ${baseline.n} manual answers. Reported by the review: ${ms(baseline.reportedMs)} (difference ${baseline.deltaVsReportedMs === null ? 'n/a' : `${baseline.deltaVsReportedMs} ms`}); the recompute is used. Chat-only split is not derivable: legacy records carry no requestKind.`,
    '',
    '## Manual answers: ask to first readable',
    '',
    '| Group | n | median | p90 |',
    '| --- | --- | --- | --- |',
    row('baseline (meeting 83)', { n: baseline.n, median: baseline.median, p90: baseline.p90 }),
    row('this run, pooled', summary.manual.pooled),
    ...Object.entries(summary.manual.byKind).map(([k, g]) =>
      row(`this run, ${k}`, g.askToFirstReadable),
    ),
    '',
    `Plan target: median <= ${TARGET_MS} ms per kind. Outcomes of manual runs: ${JSON.stringify(summary.manual.outcomes)}.`,
    '',
    '## Stages per request kind',
    '',
    '| Kind | stage | n | median | p90 |',
    '| --- | --- | --- | --- | --- |',
    ...Object.entries(summary.manual.byKind).flatMap(([k, g]) => [
      `| ${k} | ask to first text | ${g.askToFirstText.n} | ${ms(g.askToFirstText.median)} | ${ms(g.askToFirstText.p90)} |`,
      `| ${k} | first text to readable | ${g.firstTextToReadable.n} | ${ms(g.firstTextToReadable.median)} | ${ms(g.firstTextToReadable.p90)} |`,
      `| ${k} | ask to settled | ${g.requestToSettled.n} | ${ms(g.requestToSettled.median)} | ${ms(g.requestToSettled.p90)} |`,
    ]),
    '',
    `Next points: ${summary.nextPoint.n} done, median ${ms(summary.nextPoint.median)} (target <= ${TARGET_MS} ms).`,
    `Delivered automatic answers: ${summary.automaticDelivered.closeToFirstReadable.n}, turn close to first readable median ${ms(summary.automaticDelivered.closeToFirstReadable.median)}.`,
    '',
    `Conditional slice C (chat framing): ${chatSliceCNote(summary)}`,
    '',
    '## Usage (tokens; USD needs the dated rate sheet)',
    '',
    `Input ${summary.usage.input}, output ${summary.usage.output}, cache read ${summary.usage.cacheRead}, cache write ${summary.usage.cacheWrite}; runs with no usage report: ${summary.usage.missing}; partial reports: ${summary.usage.partial}.`,
    '',
  ]
  return lines.join('\n')
}

export function chatSliceCNote(summary) {
  const m = summary.manual.byKind.chat?.firstTextToReadable
  if (!m || m.median === null) return 'no chat samples, cannot decide.'
  return m.median > 2000
    ? `chat first-text-to-readable median ${m.median} ms is above 2000 ms: slice C IS needed.`
    : `chat first-text-to-readable median ${m.median} ms is within 2000 ms: slice C not needed.`
}
