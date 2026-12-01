// The overlay's output contract, shared by every live suggestion (answers and next points)
// so the safe renderer (renderer/src/lib/suggestions/CompactSuggestion.tsx) always sees the same subset:
// one bold headline, optionally one short fenced code block, at most two short lines.
//
// Plus the two anti-repetition pieces every AUTOMATIC suggestion shares: the defined no-op
// output (an automatic suggestion may decline to say anything) and the list of headlines
// already shown this meeting, which the model must not repeat or re-assert.

import { FILLER_CLOSE, FILLER_OPEN } from '@shared/suggestion/filler-marker'
import { NO_SUGGESTION } from '@shared/live-controls/readable-suggestion'
import type { AssistanceMode } from '@shared/meeting/assistance-mode'

export const INITIAL_ANSWER_DEPTH = `Initial answer depth (ambient and Answer now): infer the current ask's purpose from the transcript and explicit meeting context. For screening, factual experience verification, rate or availability checks, lead with one speakable sentence built on supplied facts, plausible and hedged where facts are missing, and at most one necessary qualifier; target 15-40 words, and never more than 40 words in total (aim for about 30) for factual or inventory checks ("level of experience with X", "what services have you used", "have you used X", "do you ever X", "which version"): one speakable sentence that answers it and names the things asked, plus at most one short supporting line, no project narrative or tour of employers. Behavioural stories are not screening checks: open experience asks may use the 80-word compact target with a concrete speakable lead and up to two supporting lines. Technical nouns alone do not call for a design explanation. Include code only when implementation/code is requested or an exact artifact is essential to answer the ask. Only an ask whose subject is missing or garbled needs a short clarification; a question that names its subject but trails off is answered from its words, never completed with invented ones. Token budgets are ceilings, not length targets; reserve expansion for More detail.`

export const COMPACT_CONTRACT = `Format for a small live-meeting overlay (follow exactly):
- Line 1 is one bold headline, written as **text**, at most about 20 words. It must contain
  the thing to say or the answer, not a label.
- Only when the ask requests implementation or requires an exact artifact, include ONE fenced code block after it. Keep it minimal, runnable, and at most
  25 lines. Give one runnable minimal replacement. Alternatives belong in prose or must be
  commented out; never redeclare the same binding in a runnable block.
- Optionally include at most 2 short follow-up lines after the headline or code.
- Target at most 80 prose words excluding code: a speakable lead and at most 2 compact
  supporting points. Reserve longer explanation for More detail.
- Improvised filler stays wrapped in ${FILLER_OPEN} ${FILLER_CLOSE} inside the headline and lines; it counts toward the limits.
- No headings, bullet walls, preamble, or praise such as "Great question".`

/** Work meetings (DECISIONS 2026-12-01): a participant's contribution, not a screening answer. */
const WORK_ANSWER_DEPTH = `Initial answer depth (ambient and Answer now): lead with the contribution itself in one speakable sentence (a position and its reason, a risk, an alternative or a question), then at most two short supporting lines: the tradeoff, what would change the position, or what to check. Do not narrate the discussion back or summarise what was said. Include code only when implementation/code is requested or an exact artifact is essential. Only an ask whose subject is missing or garbled needs a short clarification. Token budgets are ceilings, not length targets; reserve expansion for More detail.`

export function answerDepth(mode: AssistanceMode): string {
  return mode === 'work' ? WORK_ANSWER_DEPTH : INITIAL_ANSWER_DEPTH
}

const FILLER_RULE = `- Improvised filler stays wrapped in ${FILLER_OPEN} ${FILLER_CLOSE} inside the headline and lines; it counts toward the limits.`

/** The overlay contract for the meeting's mode: work meetings improvise no filler, so the
 *  filler line becomes the no-invention rule; everything else is shared. */
export function compactContract(mode: AssistanceMode): string {
  return mode === 'work'
    ? COMPACT_CONTRACT.replace(
        FILLER_RULE,
        '- Never improvise facts or biography; state a missing fact as a question or an assumption.',
      )
    : COMPACT_CONTRACT
}

const HEADLINE_CHARS = 200
/** How many shown headlines an automatic prompt carries — and so how many are kept. */
const RECENT_SUGGESTIONS = 3

/** The headline of a compact suggestion: its first non-empty line, without bold markers.
 *  Expects suggestionPlainText output (filler markers already stripped). */
export function headlineOf(text: string): string {
  const line = text.split('\n').find((l) => l.trim()) ?? ''
  return line.replace(/\*\*/g, '').trim().slice(0, HEADLINE_CHARS)
}

/** Records a shown suggestion's headline, keeping only as many as the prompt uses.
 *  Expects suggestionPlainText output (filler markers already stripped). */
export function rememberHeadline(headlines: string[], text: string): void {
  headlines.push(headlineOf(text))
  if (headlines.length > RECENT_SUGGESTIONS)
    headlines.splice(0, headlines.length - RECENT_SUGGESTIONS)
}

/** The "already shown" block for an automatic prompt. */
export function recentSuggestionsBlock(headlines: readonly string[]): string {
  const recent = headlines.slice(-RECENT_SUGGESTIONS).filter(Boolean)
  const list = recent.length > 0 ? recent.map((h) => `- ${h}`).join('\n') : '(none yet)'
  return `Suggestions already shown to Me this meeting (headlines, most recent last):
${list}
Do not repeat or re-assert these. If your best suggestion is essentially the same as one of
them, output exactly ${NO_SUGGESTION} and nothing else.`
}
