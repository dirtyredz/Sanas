import { useEffect, useState } from 'react'
import { IMAGE_PICKER_SHARE_WARNING } from '@shared/live-controls/capture'
import type { OverlayComposerModel } from '../chat/composer/useOverlayComposer'
import type { OverlayNavigationModel } from '../shell/navigation/useOverlayNavigation'
import { OverlayButton } from '../controls/OverlayButton'
import { Glyph, IconScreen } from '../controls/overlay-icons'
import { OverlayCaptureAction } from './OverlayCaptureAction'
import type { CaptureStatusModel } from './useCaptureStatus'
import type { Acquisition } from './useCaptureDraft'
import { otherDisplays, windowChoices, type GrabChoice } from './grab-menu'

export function CaptureMenu({
  composer,
  active,
  answering,
  capture,
  shortcut,
  navigation,
  panel,
}: {
  composer: OverlayComposerModel
  active: boolean
  answering: boolean
  capture: CaptureStatusModel
  shortcut: string
  navigation: OverlayNavigationModel
  panel: 'image' | 'capture' | 'windows'
}) {
  const { meetingId, canAttach } = composer
  const { close } = navigation
  const [choices, setChoices] = useState<GrabChoice[]>([])
  const [notice, setNotice] = useState(panel === 'windows' ? 'Loading windows…' : '')
  useEffect(() => {
    if (meetingId === null || panel === 'image') return
    let current = true
    const api = window.sanas.screenCapture
    const listing =
      panel === 'windows'
        ? api.windows(meetingId).then(windowChoices)
        : api.displays(meetingId).then(otherDisplays)
    void listing.then(
      (items) => {
        if (!current) return
        setChoices(items)
        setNotice(panel === 'windows' && !items.length ? 'No windows available.' : '')
      },
      () => {
        if (current)
          setNotice(
            panel === 'windows'
              ? 'Could not list windows. Try again.'
              : 'Could not list other displays.',
          )
      },
    )
    return () => {
      current = false
    }
  }, [meetingId, panel])
  function choose(choice: Acquisition) {
    close()
    composer.attach(choice)
  }
  return (
    <div
      className="ov-popover capture-menu"
      role="dialog"
      aria-label={
        panel === 'image' ? 'Attach image' : panel === 'windows' ? 'Choose window' : 'Grab screen'
      }
      id={'ov-' + panel}
      tabIndex={-1}
    >
      {panel === 'image' ? (
        <>
          <p className="ov-message">{IMAGE_PICKER_SHARE_WARNING}</p>
          <div className="capture-actions">
            <OverlayButton
              size="sm"
              variant="quiet"
              onClick={() => {
                close()
                composer.inputRef.current?.focus()
              }}
            >
              Cancel
            </OverlayButton>
            <OverlayButton
              size="sm"
              variant="primary"
              disabled={!canAttach}
              onClick={() => choose({ source: 'file' })}
            >
              Continue
            </OverlayButton>
          </div>
        </>
      ) : (
        <>
          {panel === 'windows' ? (
            <div className="capture-actions">
              <OverlayButton variant="quiet" size="sm" {...navigation.trigger('capture')}>
                ‹ Grab
              </OverlayButton>
              Choose a window
            </div>
          ) : (
            <div className="grab-sources">
              <OverlayButton
                variant="quiet"
                disabled={!canAttach}
                onClick={() => choose({ source: 'screen' })}
              >
                <IconScreen />
                Whole screen
              </OverlayButton>
              <OverlayButton
                variant="quiet"
                disabled={!canAttach}
                {...navigation.trigger('windows')}
              >
                <Glyph name="window" />
                Window…
              </OverlayButton>
              <OverlayButton variant="quiet" disabled>
                <Glyph name="region" />
                Region<small>Coming soon</small>
              </OverlayButton>
            </div>
          )}
          {notice && (
            <p className="ov-message" role="status">
              {notice}
            </p>
          )}
          {choices.map(({ label, choice }, i) => (
            <OverlayButton
              key={i}
              className="grab-choice"
              variant="quiet"
              size="sm"
              disabled={!canAttach}
              onClick={() => choose(choice)}
            >
              {panel === 'capture' && <span>Another display</span>}
              <span>{label}</span>
            </OverlayButton>
          ))}
          {panel === 'capture' && (
            <div className="capture-actions direct-capture">
              <OverlayCaptureAction
                meetingId={meetingId}
                live={active}
                answering={answering}
                capturing={capture.capturing}
                failed={capture.notice?.failed}
                onCapture={close}
              />
              <span>Explain now{shortcut ? ' · ' + shortcut : ''}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
