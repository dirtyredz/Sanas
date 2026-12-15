import { CoverageLedger } from '../../assistant/coach/coverage/ledger'
import { AnswerCoverage } from './suggestion/answers/answer-coverage'
import { isUnsortedJob } from '@shared/jobs/unsorted'
import { getDb } from '../../../db'
import { getMeeting } from '../../../db/repos/meeting/meetings'
import { listGlossary } from '../../../db/repos/job/glossary'
import { getJob } from '../../../db/repos/job/jobs'
import { historyWorker } from '../../history/live/worker-client'
import { liveRetrieval, warmSubject } from '../../history/live/policy'
import {
  pastMeetingVocabulary,
  warmIdentifierPatterns,
  type PastMeetingVocabulary,
} from '../../assistant/relevance/past-meeting-gate'
import { LiveEvidence } from '../../history/live/live-evidence'
import type { Admission, MeetingContext } from '@shared/live-controls/types'
import type { AssistSnapshot, EvidenceHandle } from './suggestion/suggestion-requests'
import {
  admitManual,
  type AssistInput,
  type ManualAdmissionDeps,
  type ManualRun,
} from './manual/manual-requests'
import { MeetingChat } from './chat/meeting-chat'
import { createDbChatStore } from './chat/chat-store'
import { sendChat, type ChatAttachment } from './chat/chat-requests'
import type { ChatAdmission } from '@shared/live-controls/chat'
import { getMeetingContext } from '../../../db/repos/meeting/meeting-context'
import { detailSource, existingDetail } from '../../../db/repos/suggestion/suggestion-grounding'
import { IPC } from '@shared/ipc'
import { loadSettings } from '../../../config/settings'
import { insertSuggestion } from '../../../db/repos/suggestion/suggestions'
import { speakerNameMap } from '../../../db/repos/transcript/speakers'
import { assistantProvider } from '../../assistant/provider/provider'
import { classifyTurn } from '../../assistant/classifier/classifier'
import { ShownLedger } from '../../assistant/answer-context/shown-ledger'
import type { TranscriptLine } from '../../assistant/prompts/prompts'
import type { TurnFinal } from '../../turns/types'
import { broadcast } from '../../../windows/broadcast'
import { isLiveMeeting, liveMeetingId } from '../status/live-meeting'
import { clearPostProcessing, markPostProcessing } from '../status/post-processing'
import { LiveAssistance } from './automatic/live-assistance'
import { SuggestionRunner, type LaneHold } from './suggestion/suggestion-runner'
import { exchangeText } from './suggestion/source-pull'
import { MeetingPrompts } from './meeting-prompts'
import { observeLatency } from './latency/latency'

// The live-assist side of the running meeting, assembled in one place: the rolling
// transcript window the prompts read, the headlines and stories already shown (so prompts do
// not repeat them), the job's system prompt, and the SuggestionRunner + LiveAssistance pair
// wired to the provider, the DB and the windows. The meeting orchestrator (../index.ts)
// owns lifecycle, STT and the audio clock; it hands this the identity-resolved finals and
// drives `assistance` with lifecycle calls. Stage timing (./latency.ts) goes to the main
// log as one redacted line per finished answer or rejected candidate.

const WINDOW_LINES = 200 // rolling finals kept for prompt assembly

export class LiveSession {
  private readonly answers = new AnswerCoverage(
    () => performance.now(),
    (card) => broadcast(IPC.AnswerSelected, card),
  )
  readonly assistance: LiveAssistance
  private coverage: CoverageLedger | null = null
  private readonly finals: TurnFinal[] = []
  private readonly window: TranscriptLine[] = []
  private readonly shown = new ShownLedger()
  private readonly runner: SuggestionRunner
  private snapshot: () => AssistSnapshot | null = () => null
  private readonly prompts = new MeetingPrompts()
  private historyScope: {
    meetingId: number
    jobId: number
    vocab: PastMeetingVocabulary
    evidence: LiveEvidence
  } | null = null
  /** A typed or chat request waiting on past-meeting evidence. It holds the hotkey lane in the
   *  runner from admission to dispatch, so Answer now and every other caller read it busy.
   *  `dropped` tells its owner when it is cancelled instead of dispatched. */
  private typedPending: { handle: EvidenceHandle; hold: LaneHold; dropped?: () => void } | null =
    null
  /** The meeting's Agent Chat thread and steering; its snapshot steers every later request. */
  readonly chat: MeetingChat

  /** `clockMs` is the meeting's audio clock, so suggestions line up with the transcript. */
  constructor(
    private readonly clockMs: () => number,
    availabilityChanged?: () => void,
  ) {
    const runner = (this.runner = new SuggestionRunner({
      provider: assistantProvider,
      emit: (event) => broadcast(IPC.SuggestionEvent, event),
      persist: (s) => {
        const id = insertSuggestion(s)
        // a late answer from a meeting that has since ended must not leak into the next one
        if (isLiveMeeting(s.meetingId)) this.shown.record(s)
        return id
      },
      hold: markPostProcessing,
      release: clearPostProcessing,
      log: (message) => console.warn(`[sanas] ${message}`),
      now: () => performance.now(),
    }))
    observeLatency((record) => console.warn(`[sanas] latency ${JSON.stringify(record)}`))
    this.chat = new MeetingChat(
      {
        now: () => Date.now(),
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
      () => this.assistance.steeringChanged(),
      createDbChatStore(() => Date.now()),
    )
    this.assistance = new LiveAssistance({
      coverage: this.answers,
      now: () => performance.now(),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      settings: loadSettings,
      retrieve: (meetingId, text, automatic, signal, candidateId) =>
        this.retrieve(meetingId, text, automatic, signal, candidateId),
      availabilityChanged,
      classify: (req) => classifyTurn(assistantProvider, req),
      runner,
      snapshot: (this.snapshot = () => {
        const meetingId = liveMeetingId()
        if (meetingId === null) return null
        let names: ReadonlyMap<number, string> | undefined
        try {
          names = speakerNameMap(meetingId)
        } catch (e) {
          console.warn('[sanas] could not read speaker names:', e) // labels fall back to S1/S2
        }
        return {
          ...this.prompts.snapshot(),
          coverage: this.coverage?.snapshot(),
          meetingId,
          atMs: Math.round(clockMs()),
          window: [...this.window],
          names,
          ...this.shown.snapshot(),
          steering: this.chat.steering.snapshot(),
        }
      }),
      log: (message) => console.warn(`[sanas] ${message}`),
    })
  }

  /** A new meeting (not a resume): empty window and headlines, the job's prompt, and
   *  assistance started. A resume keeps all of it and only restarts assistance. */
  begin(jobId: number): void {
    this.historyScope?.evidence.clear()
    this.historyScope = null
    this.cancelTyped()
    this.chat.begin(liveMeetingId()!)
    this.answers.reset()
    this.finals.length = 0
    this.window.length = 0
    this.shown.reset()
    this.assistance.contextChanged(0)
    this.assistance.start()
    this.prompts.begin(jobId, getMeetingContext(liveMeetingId()!))
    const job = getJob(jobId)
    // Early exit mirroring ELIGIBLE_MEETING_SQL (db/repos/job/eligible-meeting.ts); "ended" cannot
    // apply to the live meeting, so only the Unsorted and practice parts are tested here.
    if (!(job && isUnsortedJob(job)) && !getMeeting(liveMeetingId()!)?.practice) {
      const glossary = listGlossary(jobId)
        .slice(0, 100)
        .map((t) => t.term.slice(0, 100))
      const meetingId = liveMeetingId()!
      const scope = (this.historyScope = {
        meetingId,
        jobId,
        evidence: new LiveEvidence(
          { jobId, meetingId },
          {
            query: (q) => historyWorker(getDb().name).query(q),
          },
        ),
        vocab: pastMeetingVocabulary(this.prompts.snapshot().reference, glossary, [
          job?.name ?? '',
          job?.companyInfo ?? '',
        ]),
      })
      void warmIdentifierPatterns(scope.vocab, () => this.historyScope !== scope)
      historyWorker(getDb().name).warm({
        jobId,
        meetingId: scope.meetingId,
        identifiers: [...scope.vocab.identifiers],
        subject: warmSubject(scope.vocab),
      })
    }
    this.coverage = new CoverageLedger(this.prompts.coverageCatalog)
    this.assistance.setAnswerEveryQuestion(loadSettings().answerEveryQuestion)
  }

  /** An applied context revision: new grounding for later requests, and coaching restarts
   *  so a next point built on the old context is never shown. Started answers keep theirs. */
  applyContext(context: MeetingContext): void {
    this.prompts.applyContext(context)
    this.assistance.contextChanged(this.clockMs())
  }

  /** True while no requested answer holds the hotkey lane (checked before a capture). */
  canRequest(): boolean {
    return this.runner.canStart('hotkey')
  }

  request(input: AssistInput, run?: ManualRun): Admission {
    return admitManual(
      {
        canStart: () => this.canRequest(),
        settings: loadSettings,
        detailSource,
        existingDetail,
        admitted: () => this.assistance.manualAdmitted(),
        start: (request, lifecycle) => this.runner.start(request, lifecycle),
        typedEvidence: (text, dispatch, dropped) =>
          this.typedEvidence(input.meetingId, text, dispatch, dropped),
      },
      this.snapshot(),
      input,
      run,
    )
  }

  /** One Agent Chat message on the requested lane (chat/chat-requests.ts). */
  sendChat(meetingId: number, text: string, attachment?: ChatAttachment): ChatAdmission {
    return sendChat(
      { chat: this.chat, admit: (input, run) => this.request(input, run), now: () => Date.now() },
      meetingId,
      text,
      attachment,
    )
  }

  /** The meeting ended (Stop, or a Start that never connected): its chat goes with it. */
  endChat(): void {
    this.cancelTyped()
    this.chat.end()
  }

  /** Searches past meetings for a typed or chat request (25 ms), holding the hotkey lane until
   *  `dispatch` starts on it, if the meeting is still the request's; otherwise `dropped` runs.
   *  False when nothing is searched. */
  private typedEvidence(
    meetingId: number,
    text: string,
    dispatch: (evidence: string, start: ManualAdmissionDeps['start']) => void,
    dropped?: () => void,
  ): boolean {
    const handle = this.retrieve(meetingId, text, false)
    if (!handle) return false
    const hold = this.runner.reserve('hotkey')
    if (!hold) {
      handle.cancel()
      return false
    }
    const pending = (this.typedPending = { handle, hold, dropped })
    void handle.ready.then((evidence) => {
      if (this.typedPending !== pending) return
      this.typedPending = null
      try {
        if (liveMeetingId() !== meetingId) {
          console.warn('[sanas] typed request dropped: the meeting changed')
          dropped?.()
          return
        }
        dispatch(evidence, (request, lifecycle) => this.runner.start(request, lifecycle, hold))
      } catch (e) {
        console.warn('[sanas] typed request failed to start:', e)
        dropped?.()
      } finally {
        hold.release()
      }
    })
    return true
  }

  private cancelTyped(): void {
    const pending = this.typedPending
    this.typedPending = null
    pending?.hold.release()
    pending?.handle.cancel()
    pending?.dropped?.()
  }

  /** Past-meeting evidence for one request, frozen at 10 ms (automatic, next point) or 25 ms
   *  (requested), from the meeting's evidence cache when the same query already ran
   *  (live-evidence.ts); null when the exchange names no identifier or the meeting has no
   *  history. */
  private retrieve(
    meetingId: number,
    text: string,
    automatic: boolean,
    signal?: AbortSignal,
    candidateId?: number,
  ): EvidenceHandle | null {
    const scope = this.historyScope
    if (!scope || scope.meetingId !== meetingId) return null
    const retrieval = liveRetrieval(scope.vocab, text, exchangeText(text, this.window))
    if (!retrieval) return null
    return scope.evidence.request(retrieval, automatic ? 10 : 25, signal, (e, path) =>
      console.warn(
        '[sanas] retrieval',
        JSON.stringify({ meetingId, candidateId, automatic, path, ...e }),
      ),
    )
  }

  /** One persisted-or-not final: into the prompt window, then to live assistance. */
  final(line: TranscriptLine, turn: TurnFinal): void {
    this.coverage?.final(turn)
    this.finals.push({ ...turn })
    if (this.finals.length > WINDOW_LINES) this.finals.shift()
    this.window.push(line)
    if (this.window.length > WINDOW_LINES) this.window.shift()
    this.assistance.final(turn)
    const scope = this.historyScope
    // The queries the next requests would make, run ahead in the worker (live-evidence.ts).
    scope?.evidence.speculate(() =>
      this.assistance
        .retrievalTexts()
        .flatMap((text) => liveRetrieval(scope.vocab, text, exchangeText(text, this.window)) ?? []),
    )
  }

  /** A voice was (un)pinned as the user: relabel the window so the next prompt agrees, and
   *  drop pending work built on the old identity (old turns stay old). */
  relabel(speaker: number, isUser: boolean): void {
    for (const line of this.window) if (line.speaker === speaker) line.isUser = isUser
    if (!isUser) this.coverage?.retract(speaker)
    for (const final of this.finals)
      if (final.speaker === speaker) {
        final.role = isUser ? 'user' : 'other'
        if (isUser) this.coverage?.final(final)
      }
    this.cancelTyped()
    this.historyScope?.evidence.clear()
    this.assistance.identityChanged()
  }

  /** What the post-stop summary reads: a copy of the window and the meeting's prompt. */
  closing(): { window: TranscriptLine[]; prompt: string } {
    return { window: [...this.window], prompt: this.prompts.closingPrompt() }
  }
}
