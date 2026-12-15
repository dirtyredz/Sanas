import type {
  Admission,
  ContextUpdate,
  ManualRequest,
  MeetingContext,
} from '@shared/live-controls/types'
import type {
  ChatAdmission,
  ChatEvent,
  ChatPinRequest,
  ChatPinRemoveRequest,
  ChatSendRequest,
  ChatSnapshot,
  SteeringView,
} from '@shared/live-controls/chat'
import { IPC } from '@shared/ipc'
import { getMeetingContext, saveMeetingContext } from '../../db/repos/meeting/meeting-context'
import { broadcast } from '../../windows/broadcast'
import type { LiveSession } from './assist/live-session'
import type { TypedQuestionWithScreen } from './assist/manual/capture-ports'
import { applyContext } from './context/session'
import { isLiveMeeting, liveMeetingId } from './status/live-meeting'

interface LiveControlsDeps {
  serialize<T>(fn: () => Promise<T>): Promise<T>
  clockMs(): number
  live: LiveSession
  captures: TypedQuestionWithScreen
}

/** Thin facade for controls that act on the running meeting without owning its lifecycle. */
export function createLiveControls(deps: LiveControlsDeps): {
  updateMeetingContext(update: ContextUpdate): Promise<MeetingContext>
  requestAssist(input: ManualRequest): Promise<Admission>
  answerEveryQuestionState(): { meetingId: number | null; enabled: boolean }
  setAnswerEveryQuestion(meetingId: number, enabled: boolean): Promise<void>
  getChat(meetingId: number): ChatSnapshot
  sendChat(request: ChatSendRequest): Promise<ChatAdmission>
  clearSteering(meetingId: number): Promise<SteeringView>
  addPin(request: ChatPinRequest): Promise<SteeringView>
  removePin(request: ChatPinRemoveRequest): Promise<SteeringView>
  subscribeChat(listener: (event: ChatEvent) => void): () => void
} {
  const chat = deps.live.chat
  const answerEveryQuestionState = (): { meetingId: number | null; enabled: boolean } => ({
    meetingId: liveMeetingId(),
    enabled: deps.live.assistance.answerEveryQuestionEnabled(),
  })

  return {
    updateMeetingContext: (update) =>
      deps.serialize(async () => {
        if (!isLiveMeeting(update.meetingId)) throw new Error('This meeting is no longer active.')
        return applyContext(
          getMeetingContext(update.meetingId),
          update,
          Math.round(deps.clockMs()),
          saveMeetingContext,
          (next) => {
            deps.live.applyContext(next)
            broadcast(IPC.MeetingContextChanged, next)
          },
        )
      }),
    requestAssist: (input) =>
      deps.serialize(async () => {
        if (!isLiveMeeting(input.meetingId)) throw new Error('This meeting is no longer active.')
        // a typed question with an attached screen sends the main-owned draft, never text alone
        if (input.kind === 'typed' && input.captureToken)
          return deps.captures.sendWithDraft(input, input.captureToken)
        return deps.live.request(input)
      }),
    answerEveryQuestionState,
    setAnswerEveryQuestion: (meetingId, enabled) =>
      deps.serialize(async () => {
        if (!isLiveMeeting(meetingId)) throw new Error('This meeting is no longer active.')
        deps.live.assistance.setAnswerEveryQuestion(enabled)
        broadcast(IPC.AnswerEveryQuestionChanged, answerEveryQuestionState())
      }),
    // Agent Chat: each call names its meeting and fails for any meeting but the live one
    getChat: (meetingId) => chat.snapshot(meetingId),
    sendChat: (request) =>
      deps.serialize(async () => deps.live.sendChat(request.meetingId, request.text)),
    clearSteering: (meetingId) => deps.serialize(async () => chat.clearSteering(meetingId)),
    addPin: (request) => deps.serialize(async () => chat.addPin(request.meetingId, request.text)),
    removePin: (request) =>
      deps.serialize(async () => chat.removePin(request.meetingId, request.pinId)),
    subscribeChat: (listener) => chat.subscribe(listener),
  }
}
