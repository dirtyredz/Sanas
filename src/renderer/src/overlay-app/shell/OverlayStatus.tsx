import type { MeetingState } from '@shared/types'
import type { CaptureStatusModel } from '../capture/useCaptureStatus'
import { OpenSanasButton } from '../controls/OpenSanasButton'

export function meetingWarnings(meeting: MeetingState) {
  return [
    meeting.speakerIdentity?.identityNeedsConfirmation &&
      'Identify your voice again. Automatic answers and Next point are paused. Answer now still works.',
    meeting.error || (meeting.status === 'error' && 'Sanas hit an error.'),
    meeting.automaticAnswerWarning,
    meeting.captureWarning,
    meeting.noResume && 'No resume or profile',
  ].filter((message): message is string => !!message)
}

export function OverlayStatus({
  meeting,
  capture,
}: {
  meeting: MeetingState
  capture: CaptureStatusModel
}) {
  const warnings = meetingWarnings(meeting)
  return (
    <div className="overlay-status" aria-live="polite">
      <p>Meeting status · {meeting.status}</p>
      {warnings.map((message) => (
        <p key={message} className="ov-message ov-message--error">
          {message}
        </p>
      ))}
      {capture.notice && (
        <p className={capture.notice.failed ? 'ov-message ov-message--error' : 'ov-message'}>
          {capture.notice.text}
        </p>
      )}
      {warnings.length > 0 && <OpenSanasButton />}
    </div>
  )
}
