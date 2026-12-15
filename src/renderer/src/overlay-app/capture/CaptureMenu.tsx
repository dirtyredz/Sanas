import type { OverlayComposerModel } from '../chat/composer/useOverlayComposer'
import { OverlayButton } from '../controls/OverlayButton'
import { OverlayCaptureAction } from './OverlayCaptureAction'
import type { CaptureStatusModel } from './useCaptureStatus'

export function CaptureMenu({
  composer,
  active,
  answering,
  capture,
  shortcut,
  close,
}: {
  composer: OverlayComposerModel
  active: boolean
  answering: boolean
  capture: CaptureStatusModel
  shortcut: string
  close: () => void
}) {
  const { screen, state, meetingId } = composer
  return (
    <div
      className="ov-popover capture-menu"
      role="dialog"
      aria-label="Grab screen"
      id="ov-capture"
      tabIndex={-1}
    >
      <div className="capture-actions">
        <OverlayButton
          size="sm"
          busy={screen.state.attaching}
          disabled={state.pending || meetingId === null}
          onClick={() => {
            close()
            void screen.attach({ source: 'screen' })
            composer.inputRef.current?.focus()
          }}
        >
          {screen.state.draft ? 'Replace screen' : 'Attach screen'}
        </OverlayButton>
        <OverlayCaptureAction
          meetingId={meetingId}
          live={active}
          answering={answering}
          capturing={capture.capturing}
          failed={capture.notice?.failed}
          onCapture={close}
        />
      </div>
      <p className="ov-message">
        Attach the display under the overlay or capture and explain it now
        {shortcut ? ' (' + shortcut + ')' : ''}. Sent once, never saved.
      </p>
    </div>
  )
}
