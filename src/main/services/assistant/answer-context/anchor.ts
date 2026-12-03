// The anchor text of an answer prompt (DECISIONS 2026-11-04): which question is current and
// how the model is told to stay on it. prompts.ts composes these; the wording lives here.
// Which resume role to pick when a technology appears in several lives with the told
// stories (toldStoriesBlock), where the model sees the list it applies to.

import type { AssistanceMode } from '@shared/meeting/assistance-mode'
import { boundedExcerpt } from '../prompts/excerpt'

/** The system-prompt anchor rule: the current question decides the topic; earlier
 *  conversation and earlier suggestions are background. */
export const CURRENT_QUESTION_RULE = `Answer the current question. The prompt marks the current exchange (the question being
answered and Me's reply so far); everything earlier is background. Answer the technology and
subject the current question names. Earlier turns are background: do not bring in a technology,
employer or project story from earlier in the conversation, or from an earlier suggestion,
unless the current question asks for it. If Me has already started answering, continue Me's
answer (same employer, project and technology) rather than swapping in a different resume
story; what Me has just said about this topic outranks a resume line that merely matches more
of its keywords. Statements Me made about an earlier topic are background, not commitments
for this one.

A question that refers back ("a service like that", "that one") means what the immediately
preceding exchange was about, not an older story.`

/** Work meetings (DECISIONS 2026-12-01): the same anchoring without resume-story wording. */
const WORK_CURRENT_QUESTION_RULE = `Work from the current exchange. The prompt marks it (the turn being responded to and Me's reply so
far); everything earlier is background. Address the subject the current turn names. Do not bring
in a topic from earlier in the conversation, from an earlier suggestion or from the job context
unless the current turn asks for it. If Me has already started responding, build on what Me said
rather than switching topic. Statements Me made about an earlier topic are background, not
commitments for this one.

A turn that refers back ("a service like that", "that one") means what the immediately preceding
exchange was about.`

export function currentQuestionRule(mode: AssistanceMode): string {
  return mode === 'work' ? WORK_CURRENT_QUESTION_RULE : CURRENT_QUESTION_RULE
}

/** The short reminder printed under the question a prompt asks about. */
export const ANCHOR_REMINDER = `Answer the technology and subject THAT question names; earlier conversation is background. If
Me has already started answering, continue Me's answer rather than starting a different story.`

const WORK_ANCHOR_REMINDER = `Stay on the subject THAT turn names; earlier conversation and the job context are background. If
Me has already started responding, build on what Me said.`

export function anchorReminder(mode: AssistanceMode): string {
  return mode === 'work' ? WORK_ANCHOR_REMINDER : ANCHOR_REMINDER
}

/** How much of the question being answered a prompt carries (opening + ending kept). */
export const QUESTION_CHARS = 4000

/** Answer now: the most recent other-speaker question, picked without a classifier. Also
 *  the shape a next point's "question Me is answering" is built from. */
export interface LatestQuestion {
  speaker: string
  text: string
  /** Audio time of its first word: where the current exchange starts. */
  startMs: number
  /** Still being spoken when Answer now was pressed: it may be cut off. */
  open: boolean
}

export function latestBlock(q: LatestQuestion, mode: AssistanceMode = 'interview'): string {
  const cut = q.open
    ? ` It may still be cut off: answer what its words and the current exchange support, and do
not invent the rest of the question.`
    : ''
  if (mode === 'work')
    return `The most recent question or remark (Me asked for help with it now):
${q.speaker}: ${boundedExcerpt(q.text, QUESTION_CHARS)}
Give Me's contribution to THAT: answer it if it was put to Me; if it was put to someone else or is
a statement, give Me's own position on it, a risk, or a question to raise, never a reply in that
speaker's or the presenter's voice. ${WORK_ANCHOR_REMINDER}${cut}`
  return `The most recent question (Me asked for an answer to it now):
${q.speaker}: ${boundedExcerpt(q.text, QUESTION_CHARS)}
Answer THAT question. ${ANCHOR_REMINDER}${cut}`
}
