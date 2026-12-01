import { interviewApplies } from './meeting-start'

/** How live assistance treats a meeting, resolved once at Start and frozen on the meeting row
 *  (DECISIONS 2026-12-01). 'interview': the user is answering questions about themselves
 *  (resume stories, marked filler). 'work': the user is a participant in a working meeting
 *  and gets a thinking partner (position, tradeoff, risk, unraised question; nothing invented). */
export type AssistanceMode = 'work' | 'interview'

/** Interview needs a signal: Mock always; otherwise the explicit Interview choice, which
 *  defaults to on when the job has a saved resume (the same rule that applies the Interview
 *  profile, so the two cannot drift). No signal means a work meeting. Biography presence is
 *  not intent: an explicit Interview=false with a resume is still work. */
export function resolveAssistanceMode(
  interview: boolean | undefined,
  hasResume: boolean,
  practice = false,
): AssistanceMode {
  return interviewApplies(interview, hasResume, practice) ? 'interview' : 'work'
}
