import { OverlayResizeHandles } from '../layout/OverlayResizeHandles'
import { useOverlaySplit } from '../layout/useOverlaySplit'
import { OverlaySuggestions } from '../suggestions/OverlaySuggestions'
import { AgentChat } from '../chat/AgentChat'
import { OverlayHeader } from './OverlayHeader'
import { OverlayPreferences } from './OverlayPreferences'
import type { OverlaySessionModel } from './OverlaySession'
import { OverlayStatus } from './OverlayStatus'
import { OverlayTip } from '../controls/OverlayTip'
import { MeetingContextPopover } from '../chat/context/MeetingContextPopover'
import { PinPopover } from '../chat/context/PinPopover'
import { CaptureMenu } from '../capture/CaptureMenu'

export function OverlayShell({ session }: { session: OverlaySessionModel }): React.JSX.Element {
  const {
    meeting,
    settings,
    navigation,
    suggestions,
    manual,
    active,
    composer,
    capture,
    windowState,
    meetingId,
  } = session
  const split = useOverlaySplit(
    settings.answerRatio,
    settings.setAnswerRatio,
    settings.persistAnswerRatio,
  )
  const { popover } = navigation
  return (
    <div className="overlay-panel">
      <OverlayHeader
        meeting={meeting}
        capture={capture}
        windowState={windowState}
        navigation={navigation}
        every={session.answerEveryQuestion.enabled}
      />
      {popover === 'preferences' && (
        <div
          className="ov-popover"
          role="dialog"
          aria-label="Overlay preferences"
          id="ov-preferences"
        >
          <OverlayPreferences
            settings={settings}
            answerEveryQuestion={session.answerEveryQuestion}
          />
        </div>
      )}
      <div
        className="ov-popover"
        role="dialog"
        aria-label="Meeting status"
        id="ov-status"
        tabIndex={-1}
        hidden={popover !== 'status'}
      >
        <OverlayStatus meeting={meeting} capture={capture} />
      </div>
      <div className="overlay-main" ref={split.contentRef} style={{ gridTemplateRows: split.rows }}>
        <OverlaySuggestions
          chat={session.chat}
          model={suggestions}
          manual={manual}
          live={active}
          status={meeting.status}
          navigation={navigation}
        />
        <OverlayTip text="Drag or use arrow keys to resize. Double-click to reset.">
          <div
            className="overlay-divider"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize Suggestions and Agent chat"
            tabIndex={0}
            {...split.dividerProps}
          />
        </OverlayTip>
        <AgentChat
          chat={session.chat}
          selection={suggestions.selected?.meetingId === meetingId ? suggestions.selected.text : ''}
          composer={composer}
          navigation={navigation}
        />
      </div>
      <div
        className="ov-popover context-popover"
        id="ov-context"
        role="dialog"
        aria-label="Meeting context"
        tabIndex={-1}
        hidden={popover !== 'context'}
      >
        {meetingId === null ? (
          <p>Start a meeting to edit context.</p>
        ) : (
          <MeetingContextPopover meetingId={meetingId} />
        )}
      </div>
      {popover === 'pins' && (
        <PinPopover key={meetingId} chat={session.chat} close={navigation.close} />
      )}
      {(popover === 'capture' || popover === 'windows' || popover === 'image') && (
        <CaptureMenu
          key={popover}
          panel={popover}
          navigation={navigation}
          composer={composer}
          active={active}
          answering={suggestions.requestedInFlight}
          capture={capture}
          shortcut={windowState.shortcuts.capture}
        />
      )}
      <OverlayResizeHandles />
    </div>
  )
}
