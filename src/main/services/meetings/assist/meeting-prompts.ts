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
import { buildSystemPrompt, jobBackgroundText } from '../../assistant/prompts/prompts'
import { noBiographyNote } from '../../assistant/prompts/meeting-role'
import {
  indexJobBackground,
  indexReferenceDoc,
  type ReferenceIndex,
} from '../../assistant/relevance/reference-gate'

/** The meeting's prompt state: one system prompt (persona, job context and talking points,
 *  glossary, candidate facts, the work/interview role) frozen at Start with its immutable
 *  grounding row, the job reference document with its identifiers derived at Start (never in
 *  the system prompt), plus the current meeting-context revision that requests carry in their
 *  user content. A work meeting's live system prompt leaves Project scope and Glossary out: they
 *  are gated background like the reference document (`background`), while the closing summary
 *  keeps the complete Start-time prompt. The assistance mode is read from the meeting row,
 *  never re-resolved. */
export class MeetingPrompts {
  coverageCatalog = buildCoverageCatalog(null)
  private system = ''
  private mode: AssistanceMode = 'work'
  private groundingContextId: number | undefined
  private context: MeetingContext | null = null
  private reference: ReferenceIndex = { text: '', identifiers: [] }
  private background: ReferenceIndex | undefined
  private closing = ''

  begin(jobId: number, context: MeetingContext): void {
    const job = getJob(jobId)
    this.coverageCatalog = buildCoverageCatalog(job)
    const glossary = listGlossary(jobId)
    const grounding = getMeetingGrounding(context.meetingId)
    this.mode = grounding.mode
    const facts = grounding.hasBiography
      ? meetingCandidateFacts(grounding)
      : noBiographyNote(grounding.mode)
    const memory = ordinaryJob(jobId) ? getApprovedMemory(jobId).text : ''
    const system = (omitBackground: boolean): string =>
      buildSystemPrompt(job, glossary, memory, grounding.mode, { omitBackground }) + facts
    const gated = grounding.mode === 'work'
    this.closing = system(false)
    this.system = gated ? system(true) : this.closing
    this.groundingContextId = saveMeetingGrounding(context.meetingId, this.system)
    const platform = [job?.name ?? '', job?.companyInfo ?? '']
    this.reference = indexReferenceDoc(getJobReferenceDoc(jobId)?.text ?? '', platform)
    this.background = gated
      ? indexJobBackground(
          jobBackgroundText(job, glossary),
          glossary.map((g) => g.term),
          this.reference,
          platform,
        )
      : undefined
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
    background?: ReferenceIndex
  } {
    return {
      system: this.system,
      assistanceMode: this.mode,
      groundingContextId: this.groundingContextId,
      contextRevision: this.context?.revision,
      meetingText: this.context?.text,
      reference: this.reference,
      background: this.background,
    }
  }

  /** The complete Start-time system prompt (background included) for the closing summary. */
  closingPrompt(): string {
    return this.closing
  }
}
