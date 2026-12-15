import { registerMemoryIpc } from './jobs/memory'
import { registerJobResumeIpc } from './jobs/resume/job-resume'
import { registerJobReferenceDocIpc } from './jobs/reference-doc/reference-doc'
import { registerJobsIpc } from './jobs/jobs'
import { registerJobApplicationsIpc } from './jobs/applications'
import { registerJobDeletionIpc } from './jobs/deletion'
import { registerMockInterviewIpc } from './mock-interview/mock-interview'
import { registerUpdatesIpc } from './shell/updates'
import { ipcMain } from 'electron'
import { registerLiveControlsIpc } from './live-controls/live-controls'
import { registerChatIpc } from './live-controls/chat'
import { registerScreenCaptureIpc } from './screen-capture/screen-capture'
import { registerPresentationHistoryIpc } from './history/presentation-history'
import { registerHotkeysIpc } from './platform/hotkeys'
import { registerWindowsIpc } from './shell/windows'
import { registerAudioIpc } from './audio/register-audio'
import { IPC } from '@shared/ipc'
import type { AnswerNowOutcome } from '@shared/live-controls/types'
import { loadSettings, saveSettings, toView } from '../config/settings'
import { applyOverlayOpacity } from '../windows/overlay-window'
import {
  startMeeting,
  pauseMeeting,
  resumeMeeting,
  stopMeeting,
  pinSpeaker,
  answerNow,
  assistanceSettingsChanged,
  currentState,
} from '../services/meetings'
import {
  optionalText,
  requireBool,
  requireMeetingStart,
  requireId,
  requireIdList,
  requireSettingsPatch,
  requireSpeaker,
  requireText,
} from './validate'
import { getMeetingGrounding } from '../db/repos/meeting/meeting-grounding'
import { listMeetings, getMeeting, renameMeeting } from '../db/repos/meeting/meetings'
import { fileMeeting } from '../services/meetings/status/filing'
import { removeMeeting } from '../services/meetings/records/remove'
import { mergeMeetings } from '../services/meetings/postprocess/merge/merge'
import { previewRetention, runRetention } from '../services/platform/retention'
import { listSegments } from '../db/repos/transcript/segments'
import { askHistory, searchTranscripts } from '../services/history'
import { exportMeetingMarkdown } from '../services/meetings/records/export'
import { summarizeStoredMeeting } from '../services/meetings/summary/summarize'
import { emailMeetingSummary } from '../services/meetings/summary/summary-email'
import { listSuggestions } from '../db/repos/suggestion/suggestions'
import { listSpeakerNames, setSpeakerName, mergeSpeakers } from '../db/repos/transcript/speakers'
import { broadcast } from '../windows/broadcast'

// Thin handlers only — validate (./validate.ts) and delegate (see STRUCTURE.md).

export function registerIpcHandlers(): void {
  registerJobsIpc()
  registerMemoryIpc()
  registerJobDeletionIpc()
  registerJobApplicationsIpc()
  registerJobResumeIpc()
  registerJobReferenceDocIpc()
  registerMockInterviewIpc()
  registerUpdatesIpc()
  registerPresentationHistoryIpc()
  registerHotkeysIpc()
  registerLiveControlsIpc()
  registerChatIpc() // app lifetime: its event forwarding ends with the process
  registerScreenCaptureIpc()
  registerWindowsIpc()
  ipcMain.handle(IPC.SettingsGet, () => toView(loadSettings()))

  ipcMain.handle(IPC.SettingsSet, (_e, raw: unknown) => {
    const patch = requireSettingsPatch(raw)
    const next = saveSettings(patch)
    if (patch.overlayOpacity !== undefined) applyOverlayOpacity(next.overlayOpacity)
    assistanceSettingsChanged(patch) // live assistance decides which keys concern it
    const view = toView(next)
    broadcast(IPC.SettingsChanged, view)
    return view
  })

  ipcMain.handle(IPC.MeetingStart, (_e, jobId: unknown, channels: unknown, options: unknown) =>
    // validate at ingress: an optional job id, and only 1 or 2 are meaningful capture topologies
    startMeeting(
      jobId === undefined || jobId === null ? undefined : requireId(jobId, 'job id'),
      channels === 2 ? 2 : 1,
      requireMeetingStart(options),
    ),
  )
  ipcMain.handle(IPC.MeetingGetState, () => currentState())
  ipcMain.handle(IPC.MeetingPause, () => pauseMeeting())
  ipcMain.handle(IPC.MeetingResume, (_e, channels: unknown) =>
    // only 1 or 2 are meaningful; main refuses a topology the meeting did not start with
    resumeMeeting(channels === 2 ? 2 : 1),
  )
  ipcMain.handle(IPC.MeetingStop, () => stopMeeting())
  ipcMain.handle(IPC.MeetingPinSpeaker, (_e, speaker: unknown, isUser: unknown) =>
    pinSpeaker(requireSpeaker(speaker, 'speaker'), requireBool(isUser, 'pin')),
  )
  ipcMain.handle(IPC.AssistNow, (): AnswerNowOutcome => answerNow())

  // fire-and-forget audio stream — .on, not .handle (no reply per chunk)
  registerAudioIpc()

  // meeting history
  ipcMain.handle(IPC.MeetingsList, (_e, jobId: unknown) => listMeetings(requireId(jobId, 'job id')))
  ipcMain.handle(IPC.MeetingsDelete, (_e, id: unknown) => {
    switch (removeMeeting(requireId(id, 'meeting id'))) {
      case 'live':
        throw new Error('This meeting is still running — stop it first.')
      case 'audio-locked':
        throw new Error('The recording is still in use by another program — try again in a moment.')
      case 'busy':
        throw new Error('This meeting is still being written to — try again in a moment.')
    }
  })
  ipcMain.handle(IPC.MeetingsRename, (_e, id: unknown, title: unknown) =>
    renameMeeting(requireId(id, 'meeting id'), requireText(title, 'title', 200)),
  )
  ipcMain.handle(IPC.MeetingsMove, (_e, id: unknown, jobId: unknown) =>
    fileMeeting(requireId(id, 'meeting id'), requireId(jobId, 'job id')),
  )
  ipcMain.handle(IPC.MeetingsExport, (_e, id: unknown) =>
    exportMeetingMarkdown(requireId(id, 'meeting id')),
  )
  ipcMain.handle(IPC.MeetingsGet, (_e, id: unknown) => getMeeting(requireId(id, 'meeting id')))
  ipcMain.handle(
    IPC.MeetingsGetResume,
    (_e, id: unknown) => getMeetingGrounding(requireId(id, 'meeting id')).resume,
  )
  ipcMain.handle(IPC.MeetingsMerge, (_e, ids: unknown) =>
    mergeMeetings(requireIdList(ids, 'meeting ids', 2)),
  )
  ipcMain.handle(IPC.MeetingsSummarize, (_e, id: unknown) =>
    summarizeStoredMeeting(requireId(id, 'meeting id')),
  )
  ipcMain.handle(IPC.MeetingsEmailSummary, (_e, id: unknown) =>
    emailMeetingSummary(requireId(id, 'meeting id')),
  )
  ipcMain.handle(IPC.SegmentsList, (_e, meetingId: unknown) =>
    listSegments(requireId(meetingId, 'meeting id')),
  )
  ipcMain.handle(IPC.SuggestionsList, (_e, meetingId: unknown) =>
    listSuggestions(requireId(meetingId, 'meeting id')),
  )
  ipcMain.handle(IPC.SpeakersList, (_e, meetingId: unknown) =>
    listSpeakerNames(requireId(meetingId, 'meeting id')),
  )
  ipcMain.handle(IPC.SpeakersRename, (_e, meetingId: unknown, speaker: unknown, name: unknown) =>
    setSpeakerName(
      requireId(meetingId, 'meeting id'),
      requireSpeaker(speaker, 'speaker'),
      optionalText(name, 100),
    ),
  )
  ipcMain.handle(IPC.SpeakersMerge, (_e, meetingId: unknown, from: unknown, to: unknown) =>
    mergeSpeakers(
      requireId(meetingId, 'meeting id'),
      requireSpeaker(from, 'speaker'),
      requireSpeaker(to, 'speaker'),
    ),
  )
  ipcMain.handle(IPC.SegmentsSearch, (_e, query: unknown) =>
    typeof query === 'string' && query.trim().length >= 2 ? searchTranscripts(query) : [],
  )
  ipcMain.handle(IPC.HistoryAsk, (_e, question: unknown, jobId: unknown) =>
    askHistory(
      requireText(question, 'question', 500),
      jobId === undefined || jobId === null ? undefined : requireId(jobId, 'job id'),
    ),
  )
  ipcMain.handle(IPC.RetentionPreview, () => previewRetention())
  ipcMain.handle(IPC.RetentionRun, () => runRetention())
}
