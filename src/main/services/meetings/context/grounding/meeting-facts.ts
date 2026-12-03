import type { MeetingGrounding } from '../../../../db/repos/meeting/meeting-grounding'
import {
  candidateFacts,
  interviewProfileFacts,
  ownerBackgroundFacts,
} from '../../../assistant/prompts/candidate-data'

/** Candidate-facts prompt block for a meeting's grounding; empty when it has neither
 *  resume nor profile. A work meeting carries a resume only as the owner's background. */
export function meetingCandidateFacts(
  grounding: Pick<MeetingGrounding, 'resume' | 'interviewProfile' | 'mode'>,
): string {
  const resume = grounding.resume?.text ?? ''
  if (grounding.mode === 'work') return ownerBackgroundFacts(resume)
  return candidateFacts(resume) + interviewProfileFacts(grounding.interviewProfile)
}
