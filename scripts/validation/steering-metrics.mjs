// Pure scoring and formatting for overlay-steering validation B and C (docs/plans/overlay-chat-unified.md).
// No I/O: the probe collects timings, this module judges and renders them.

export const TARGETS = Object.freeze({
  medianFirstSuggestionMs: 3000,
  maxPendingAckMs: 150,
  requiredPairedReplies: 3,
  expiryMs: 120_000,
  expiryToleranceMs: 15_000,
})

export const BASELINE =
  'capability absent at 2ca19be (no steering chat, chip, Clear or expiry; nothing measured)'

export function median(values) {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** runs: [{ pendingAckMs, firstSuggestionMs, replyOk }] with null for a stage that never happened. */
export function evaluateSteering(runs) {
  const medianFirst = median(runs.map((r) => r.firstSuggestionMs))
  const acks = runs.map((r) => r.pendingAckMs)
  const maxAck = acks.every((v) => Number.isFinite(v)) && acks.length ? Math.max(...acks) : null
  const paired = runs.filter((r) => r.replyOk && Number.isFinite(r.firstSuggestionMs)).length
  const checks = {
    medianFirstSuggestion: medianFirst !== null && medianFirst <= TARGETS.medianFirstSuggestionMs,
    pendingAck: maxAck !== null && maxAck <= TARGETS.maxPendingAckMs,
    pairedReplies: runs.length >= TARGETS.requiredPairedReplies && paired === runs.length,
  }
  return {
    medianFirstSuggestionMs: medianFirst,
    maxPendingAckMs: maxAck,
    pairedReplies: paired,
    runs: runs.length,
    checks,
    pass: Object.values(checks).every(Boolean),
  }
}

/** c: { chipShown[], clear: {chipGone, goneMs, staysGone}, expiry: {...}|null, newMeeting: {...}|null }; null sections = not run. */
export function evaluateContinuing(c) {
  const checks = {
    chipShowsInstruction: c.chipShown.length > 0 && c.chipShown.every(Boolean),
    clearRemovesInstruction: !!c.clear && c.clear.chipGone === true && c.clear.staysGone === true,
  }
  if (c.expiry) {
    const gone = c.expiry.chipGone === true
    const near = Math.abs(c.expiry.elapsedMs - TARGETS.expiryMs) <= TARGETS.expiryToleranceMs
    checks.expiryRemovesInstruction = gone && near && c.expiry.staysGone === true
  }
  if (c.newMeeting) checks.newMeetingStartsClean = c.newMeeting.chipAbsent === true
  const skipped = [c.expiry ? null : 'expiry', c.newMeeting ? null : 'newMeeting'].filter(Boolean)
  return {
    checks,
    skipped,
    staleActiveInstructions: Object.values(checks).filter((v) => !v).length,
    pass: Object.values(checks).every(Boolean),
  }
}

const ms = (v) => (Number.isFinite(v) ? `${Math.round(v)} ms` : 'n/a')
const mark = (ok) => (ok ? 'PASS' : 'FAIL')

export function formatMarkdown(result) {
  const { steering, continuing, layout } = result
  const lines = [
    '# Overlay steering validation',
    '',
    `Run: ${result.startedAt} · Sanas ${result.app ?? 'installed'} · overlay ${result.viewport ?? 'unknown size'}`,
    `Overall: **${mark(result.pass)}** (steering ${mark(steering.pass)}, continuing ${mark(continuing.pass)})`,
    `Baseline: ${BASELINE}`,
    '',
    '## B. Steering responsiveness',
    '',
    '| Run | Pending ack | First changed suggestion | Paired reply |',
    '| --- | --- | --- | --- |',
    ...result.runs.map(
      (r, i) =>
        `| ${i + 1} | ${ms(r.pendingAckMs)} | ${ms(r.firstSuggestionMs)} | ${r.replyOk ? 'yes' : 'no'} |`,
    ),
    '',
    `- Median first changed suggestion: ${ms(steering.medianFirstSuggestionMs)} (target <= ${TARGETS.medianFirstSuggestionMs} ms): ${mark(steering.checks.medianFirstSuggestion)}`,
    `- Max pending acknowledgement: ${ms(steering.maxPendingAckMs)} (target <= ${TARGETS.maxPendingAckMs} ms): ${mark(steering.checks.pendingAck)}`,
    `- Paired agent replies: ${steering.pairedReplies}/${steering.runs} (target ${TARGETS.requiredPairedReplies}/${TARGETS.requiredPairedReplies}): ${mark(steering.checks.pairedReplies)}`,
    '- Relevance of each suggestion to the discussion is not machine-judged: read the screenshots.',
    '',
    '## C. Continuing steering and expiry',
    '',
    ...Object.entries(continuing.checks).map(([k, v]) => `- ${k}: ${mark(v)}`),
    ...(continuing.skipped.length ? [`- Not run: ${continuing.skipped.join(', ')}`] : []),
    '- Whether the next suggestion request omits the instruction is not observable from the overlay DOM and was not measured.',
    '',
    '## A. Two-pane workflow (real meeting)',
    '',
    `- Primary panes visible: ${layout.primaryPanes} (target 2)`,
    `- Transcript surfaces: ${layout.transcriptSurfaces} (target 0)`,
    `- Answer history navigation and return to typing: ${mark(layout.navigationReturnsToTyping)}`,
    '- Attach-context part of A and the 280x230 size are not driven by this script.',
    '',
  ]
  return lines.join('\n')
}
