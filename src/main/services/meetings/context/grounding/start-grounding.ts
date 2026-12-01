import type { MeetingResume } from '@shared/meeting/meeting-resume'
import { resolveAssistanceMode, type AssistanceMode } from '@shared/meeting/assistance-mode'
import { getJobResume } from '../../../../db/repos/job/job-resume'
import { interviewProfileSnapshot } from './profile'
import type { StartRequest } from './start-request'

export interface StartGrounding {
  resume: MeetingResume | null
  interviewProfile: string
  assistanceMode: AssistanceMode
}

/** What a new meeting snapshots, resolved synchronously inside serialized Start: the selected
 *  job's saved resume (none when no job was selected, i.e. Unsorted), the Interview profile and
 *  the assistance mode.
 *  It never resolves the bucket job, so it does not depend on call order; the caller files the
 *  meeting under `jobId ?? ensureDefaultJob()`. Live and Mock share this. */
export function resolveStartGrounding(
  jobId: number | undefined,
  request: StartRequest,
  savedProfile: string,
): StartGrounding {
  const resume = jobId === undefined ? null : getJobResume(jobId)
  return {
    resume,
    interviewProfile: interviewProfileSnapshot(request, resume !== null, savedProfile),
    assistanceMode: resolveAssistanceMode(request.interview, resume !== null, request.practice),
  }
}
