import { meetingWarnings } from './OverlayStatus'
import { useEffect, useState } from 'react'
import type { MeetingState } from '@shared/types'
import { describeMeetingStatus } from '../../lib/meeting/meeting-status'
import type { CaptureStatusModel } from '../capture/useCaptureStatus'
import { OverlayButton } from '../controls/OverlayButton'
import { IconGhost, Glyph } from '../controls/overlay-icons'
import type { OverlayWindowState } from './useOverlayWindowState'
import type { OverlayNavigationModel } from './navigation/useOverlayNavigation'
import { OverlayTip } from '../controls/OverlayTip'

function Clock() {
  const [time, setTime] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 10000)
    return () => clearInterval(timer)
  }, [])
  return <time>{time.toTimeString().slice(0, 5)}</time>
}

export function OverlayHeader({
  meeting,
  capture,
  windowState,
  navigation,
  every,
}: {
  meeting: MeetingState
  capture: CaptureStatusModel
  windowState: OverlayWindowState
  navigation: OverlayNavigationModel
  every: boolean
}) {
  const { status } = meeting
  const restore = windowState.shortcuts.overlay || 'the overlay shortcut'
  const warnings = meetingWarnings(meeting)
  const warning = warnings.length > 0 || capture.notice?.failed
  const label = meeting.speakerIdentity?.identityNeedsConfirmation
    ? 'Identify your voice again'
    : warning
      ? 'Meeting warnings'
      : 'Meeting status'
  return (
    <header className="overlay-header">
      <span className={'dot ' + status} aria-hidden="true" />
      <OverlayTip text="Open Sanas">
        <OverlayButton
          variant="quiet"
          className="title"
          aria-label="Open Sanas"
          onClick={() => void window.sanas.app.showMain().catch(() => {})}
        >
          SANAS
        </OverlayButton>
      </OverlayTip>
      <span className="overlay-status-text" role="status">
        {windowState.ghost ? (
          'Ghost · ' + restore + ' restores'
        ) : status === 'live' ? (
          <>
            Live · <Clock />
          </>
        ) : (
          describeMeetingStatus(meeting).label
        )}
      </span>
      <span className="drag-dots" />
      {every && <span className="every-label">Every question</span>}
      <span className="overlay-header-actions">
        <span className="ov-visually-hidden" role="status">
          {warnings.join(' ')} {capture.notice?.text}
        </span>
        <OverlayTip text={capture.notice?.text || label}>
          <OverlayButton
            variant="icon"
            className={warning ? 'warning' : capture.notice ? 'progress' : ''}
            aria-label={label}
            {...navigation.trigger('status')}
          >
            <Glyph name="warning" />
          </OverlayButton>
        </OverlayTip>
        <OverlayTip text={'Ghost mode: clicks pass through. Press ' + restore + ' to restore.'}>
          <OverlayButton
            variant="icon"
            aria-label="Ghost mode"
            aria-pressed={windowState.ghost}
            onClick={() => void window.sanas.overlay.setClickThrough(true)}
          >
            <IconGhost />
          </OverlayButton>
        </OverlayTip>
        <OverlayTip
          text={
            every
              ? 'Answer every question is on · Overlay preferences'
              : 'Overlay preferences (Ctrl+,)'
          }
        >
          <OverlayButton
            variant="icon"
            className={every ? 'every-on' : ''}
            aria-label="Overlay preferences"
            {...navigation.trigger('preferences')}
          >
            <Glyph name="preferences" />
          </OverlayButton>
        </OverlayTip>
      </span>
    </header>
  )
}
