// Pure scoring and formatting for overlay-steering validation B and C (docs/plans/overlay-chat-unified.md).
// No I/O: the probe collects timings, this module judges and renders them.

export const TARGETS = Object.freeze({
  medianFirstSuggestionMs: 3000,
  maxPendingAckMs: 150,
  requiredPairedReplies: 3,
  expiryMs: 120_000,
  expiryToleranceMs: 15_000,
})

/** The answer-speed goal (docs/plans/overlay-answer-speed.md), reported beside the verdict,
 *  never part of it. */
export const SPEED_GOAL_MS = 2000

export const BASELINE =
  'capability absent at 2ca19be (no steering chat, chip, Clear or expiry; nothing measured)'

export function median(values) {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** runs: [{ pendingAckMs, firstSuggestionMs, answerId, replyOk }] with null for a stage that
 *  never happened. `firstSuggestionMs` is Enter to the first readable frame of that Enter's own
 *  answer (`answerId`). `correlatedAnswers` counts runs timed against a distinct answer id. */
export function evaluateSteering(runs) {
  const medianFirst = median(runs.map((r) => r.firstSuggestionMs))
  const acks = runs.map((r) => r.pendingAckMs)
  const maxAck = acks.every((v) => Number.isFinite(v)) && acks.length ? Math.max(...acks) : null
  const paired = runs.filter((r) => r.replyOk && Number.isFinite(r.firstSuggestionMs)).length
  const timedIds = runs
    .filter((r) => Number.isFinite(r.firstSuggestionMs) && r.answerId != null)
    .map((r) => r.answerId)
  const checks = {
    medianFirstSuggestion: medianFirst !== null && medianFirst <= TARGETS.medianFirstSuggestionMs,
    pendingAck: maxAck !== null && maxAck <= TARGETS.maxPendingAckMs,
    pairedReplies: runs.length >= TARGETS.requiredPairedReplies && paired === runs.length,
  }
  return {
    medianFirstSuggestionMs: medianFirst,
    maxPendingAckMs: maxAck,
    pairedReplies: paired,
    correlatedAnswers: new Set(timedIds).size,
    meetsSpeedGoal: medianFirst !== null && medianFirst <= SPEED_GOAL_MS,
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
  const newMeeting = c.newMeeting && !c.newMeeting.notObserved ? c.newMeeting : null
  if (c.expiry) {
    const gone = c.expiry.chipGone === true
    const near = Math.abs(c.expiry.elapsedMs - TARGETS.expiryMs) <= TARGETS.expiryToleranceMs
    checks.expiryRemovesInstruction = gone && near && c.expiry.staysGone === true
  }
  if (newMeeting) checks.newMeetingStartsClean = newMeeting.chipAbsent === true
  const skipped = [c.expiry ? null : 'expiry', newMeeting ? null : 'newMeeting'].filter(Boolean)
  return {
    checks,
    skipped,
    staleActiveInstructions: Object.values(checks).filter((v) => !v).length,
    pass: skipped.length === 0 && Object.values(checks).every(Boolean),
  }
}

export function evaluateLayout(layout) {
  return { pass: !!layout && layout.primaryPanes === 2 && layout.transcriptSurfaces === 0 }
}

/** true = PASS, false = FAIL, anything else = not observed. */
const tri = (v) => (v === true ? 'PASS' : v === false ? 'FAIL' : 'SKIPPED')

const COMPACT_VIEWPORT = '280x230'

function compactStatus(c) {
  if (!c || c.notObserved) return 'SKIPPED'
  const ok =
    c.viewport === COMPACT_VIEWPORT &&
    c.primaryPanes === 2 &&
    c.transcriptSurfaces === 0 &&
    c.actionsReachable === true
  return ok ? 'PASS' : 'FAIL'
}

/** Typing focus alone proves nothing: the answer selection must also have visibly changed. */
function navigationStatus(layout) {
  const typing = layout?.navigationReturnsToTyping
  const changed = layout?.navigationSelectionChanged
  if (typing === false || changed === false) return 'FAIL'
  return typing === true && changed === true ? 'PASS' : 'SKIPPED'
}

export const ADVICE_LEGS = ['afterSteer', 'afterClear', 'afterExpiry']
const ADVICE_LABEL = {
  afterSteer: 'next automatic suggestion after the steer',
  afterClear: 'next automatic suggestion after Clear',
  afterExpiry: 'next automatic suggestion after expiry',
}

/** advice: { afterSteer, afterClear, afterExpiry? }, each { arrived, ms, length, screenshot } or
 *  absent. Whether the advice changed in a relevant way is a human judgement: this only says
 *  whether the evidence was captured. afterExpiry is required only when the expiry leg ran. */
export function evaluateAdvice(advice, expiryRan) {
  const required = ADVICE_LEGS.filter((k) => k !== 'afterExpiry' || expiryRan)
  const missing = required.filter((k) => !advice?.[k]?.arrived)
  return { captured: missing.length === 0, missing }
}

const CHECK_LABEL = {
  chipShowsInstruction: 'chip shows the instruction',
  clearRemovesInstruction: 'Clear removes the chip',
  expiryRemovesInstruction: 'expiry auto-clears the chip',
  newMeetingStartsClean: 'new meeting starts with no chip',
}

export const VERDICT_EXIT = Object.freeze({ PASS: 0, FAIL: 2, INCOMPLETE: 3 })

/** One verdict from positive evidence per planned leg. A failed leg is FAIL; a skipped or
 *  unobserved leg is INCOMPLETE and listed in `open`; only all-passing legs reach PASS. */
export function evaluateOverall({ steering, continuing, layout, advice }) {
  const legs = [
    {
      name: 'A layout (2 panes, 0 transcript surfaces)',
      status: evaluateLayout(layout).pass ? 'PASS' : 'FAIL',
    },
    {
      name: 'A answer navigation changes the answer and returns to typing',
      status: navigationStatus(layout),
    },
    { name: 'A context attachment from the chat pane', status: tri(layout?.contextAttachment) },
    {
      name: 'A compact 280x230 size (2 panes, 0 transcript, actions reachable)',
      status: compactStatus(layout?.compact),
    },
    {
      name: 'B steering (>=3 timed steers, targets, paired replies)',
      status: steering.pass ? 'PASS' : 'FAIL',
    },
  ]
  for (const key of Object.keys(CHECK_LABEL)) {
    const v = continuing.checks[key]
    legs.push({ name: CHECK_LABEL[key], status: v === undefined ? 'SKIPPED' : v ? 'PASS' : 'FAIL' })
  }
  const adv = evaluateAdvice(advice, continuing.checks.expiryRemovesInstruction !== undefined)
  legs.push({
    name: 'steering changes subsequent advice',
    status: adv.captured ? 'EVIDENCE CAPTURED (human review)' : 'OPEN',
    missing: adv.missing.map((k) => ADVICE_LABEL[k]),
  })
  const failed = legs.filter((l) => l.status === 'FAIL').map((l) => l.name)
  const open = legs.filter((l) => l.status === 'SKIPPED' || l.status === 'OPEN').map((l) => l.name)
  const verdict = failed.length ? 'FAIL' : open.length ? 'INCOMPLETE' : 'PASS'
  return { verdict, legs, failed, open, exitCode: VERDICT_EXIT[verdict] }
}

export function verdictText(overall) {
  if (overall.verdict === 'FAIL') return `FAIL: ${overall.failed.join('; ')}`
  if (overall.verdict === 'INCOMPLETE')
    return `INCOMPLETE: open legs: ${overall.open.join('; ')}. Live relevance of the advice still needs human review.`
  return 'PASS on every automated leg. Live relevance of the advice after steering, Clear and expiry needs human review (screenshots).'
}

const ms = (v) => (Number.isFinite(v) ? `${Math.round(v)} ms` : 'n/a')
const mark = (ok) => (ok ? 'PASS' : 'FAIL')

export function formatMarkdown(result) {
  const { steering, continuing, layout, overall, advice } = result
  const lines = [
    '# Overlay steering validation',
    '',
    `Run: ${result.startedAt} · Sanas ${result.app ?? 'installed'} · overlay ${result.viewport ?? 'unknown size'}`,
    `Overall: **${overall.verdict}**. ${verdictText(overall)}`,
    '',
    '## Legs',
    '',
    ...overall.legs.map(
      (l) =>
        `- ${l.name}: ${l.status}${l.missing?.length ? ` (missing: ${l.missing.join(', ')})` : ''}`,
    ),
    `Baseline: ${BASELINE}`,
    '',
    '## B. Steering responsiveness',
    '',
    '| Run | Pending ack | First readable own answer | Answer id | Paired reply |',
    '| --- | --- | --- | --- | --- |',
    ...result.runs.map(
      (r, i) =>
        `| ${i + 1} | ${ms(r.pendingAckMs)} | ${ms(r.firstSuggestionMs)} | ${r.answerId ?? 'none'} | ${r.replyOk ? 'yes' : 'no'} |`,
    ),
    '',
    `- Median first readable own answer: ${ms(steering.medianFirstSuggestionMs)} (target <= ${TARGETS.medianFirstSuggestionMs} ms): ${mark(steering.checks.medianFirstSuggestion)}`,
    `- Answers correlated to their own Enter: ${steering.correlatedAnswers}/${steering.runs}`,
    `- Speed goal (informational, not part of the verdict): median <= ${SPEED_GOAL_MS} ms: ${steering.meetsSpeedGoal ? 'MET' : 'NOT MET'}`,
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
    '## Subsequent advice (EVIDENCE CAPTURED, human review: judge relevance from the screenshots)',
    '',
    ...ADVICE_LEGS.map((k) => {
      const a = advice?.[k]
      return `- ${ADVICE_LABEL[k]}: ${a?.arrived ? `arrived after ${ms(a.ms)}, ${a.length} chars, ${a.screenshot}` : 'not captured'}`
    }),
    '',
    '## A. Two-pane workflow (real meeting)',
    '',
    `- Primary panes visible: ${layout.primaryPanes} (target 2)`,
    `- Transcript surfaces: ${layout.transcriptSurfaces} (target 0)`,
    ...overall.legs.filter((l) => l.name.startsWith('A ')).map((l) => `- ${l.name}: ${l.status}`),
    `- Compact size reading: ${layout.compact ? JSON.stringify(layout.compact) : 'not observed'}`,
    '',
  ]
  return lines.join('\n')
}
