import { buildCoverageCatalog } from '../../assistant/coach/coverage/catalog'
import { getApprovedMemory, ordinaryJob } from '../../../db/repos/job/memory/approved'
import { getMeetingGrounding } from '../../../db/repos/meeting/meeting-grounding'
import { meetingCandidateFacts } from '../context/grounding/meeting-facts'
import type { MeetingContext } from '@shared/live-controls/types'
import type { AssistanceMode } from '@shared/meeting/assistance-mode'
import { getJob } from '../../../db/repos/job/jobs'
import { getJobReferenceDoc } from '../../../db/repos/job/job-reference-doc'
import { listGlossary } from '../../../db/repos/job/glossary'
import { saveMeetingGrounding } from '../../../db/repos/suggestion/suggestion-grounding'
import { buildSystemPrompt } from '../../assistant/prompts/prompts'
import { noBiographyNote } from '../../assistant/prompts/meeting-role'
import {
  indexReferenceDoc,
  type ReferenceIndex,
} from '../../assistant/relevance/reference-sections'

/** The meeting's prompt state: one system prompt (persona, job context and talking points,
 *  glossary, candidate facts, the work/interview role) frozen at Start with its immutable
 *  grounding row, the job reference document split into sections with its identifiers derived at Start (never in
 *  the system prompt), plus the current meeting-context revision that requests carry in their
 *  user content. The assistance mode is read from the meeting row, never re-resolved. */
export class MeetingPrompts {
  coverageCatalog = buildCoverageCatalog(null)
  private system = ''
  private mode: AssistanceMode = 'work'
  private groundingContextId: number | undefined
  private context: MeetingContext | null = null
  private reference: ReferenceIndex = { sections: [], identifiers: [] }

  begin(jobId: number, context: MeetingContext): void {
    const job = getJob(jobId)
    this.coverageCatalog = buildCoverageCatalog(job)
    const glossary = listGlossary(jobId)
    const grounding = getMeetingGrounding(context.meetingId)
    this.mode = grounding.mode
    const facts = grounding.hasBiography
      ? meetingCandidateFacts(grounding)
      : noBiographyNote(grounding.mode)
    this.system =
      buildSystemPrompt(
        job,
        glossary,
        ordinaryJob(jobId) ? getApprovedMemory(jobId).text : '',
        grounding.mode,
      ) + facts
    this.groundingContextId = saveMeetingGrounding(context.meetingId, this.system)
    this.reference = indexReferenceDoc(getJobReferenceDoc(jobId)?.text ?? '', [
      job?.name ?? '',
      job?.companyInfo ?? '',
    ])
    this.context = context
  }

  applyContext(context: MeetingContext): void {
    this.context = context
  }

  snapshot(): {
    system: string
    assistanceMode: AssistanceMode
    groundingContextId?: number
    contextRevision?: number
    meetingText?: string
    reference: ReferenceIndex
  } {
    return {
      system: this.system,
      assistanceMode: this.mode,
      groundingContextId: this.groundingContextId,
      contextRevision: this.context?.revision,
      meetingText: this.context?.text,
      reference: this.reference,
    }
  }

  closingPrompt(): string {
    return this.system
  }
}
