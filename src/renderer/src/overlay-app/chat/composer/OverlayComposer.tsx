import { CHAT_MESSAGE_MAX_CHARS } from '@shared/live-controls/chat'
import type { MeetingChatModel } from '../useMeetingChat'
import { OverlayTip } from '../../controls/OverlayTip'
import { OverlayButton } from '../../controls/OverlayButton'
import { OverlayTextArea } from '../../controls/OverlayTextArea'
import { composerAction } from './composer-state'
import type { OverlayComposerModel } from './useOverlayComposer'

import { Glyph, IconScreen, IconContext } from '../../controls/overlay-icons'
import type { OverlayNavigationModel } from '../../shell/navigation/useOverlayNavigation'

export function OverlayComposer({
  model,
  chat,
  selection,
  navigation,
}: {
  chat: MeetingChatModel
  selection: string
  model: OverlayComposerModel
  navigation: OverlayNavigationModel
}): React.JSX.Element {
  const { state, screen, meetingId } = model
  const attached = screen.state.draft
  return (
    <div className="overlay-composer">
      {attached && (
        <figure className="composer-attachment">
          <img src={attached.thumbnail} alt="Attached screen" />
          <figcaption>{attached.display}</figcaption>
          <OverlayButton
            size="sm"
            variant="quiet"
            aria-label="Remove screen"
            disabled={state.pending}
            onClick={() => void screen.remove()}
          >
            ×
          </OverlayButton>
        </figure>
      )}
      <OverlayTextArea
        hideLabel
        label="Ask Sanas"
        ref={model.inputRef}
        rows={1}
        readOnly={state.pending}
        disabled={meetingId === null}
        maxLength={CHAT_MESSAGE_MAX_CHARS}
        placeholder={
          meetingId === null
            ? 'Start a meeting to ask'
            : attached
              ? 'Ask about this screen…'
              : 'Ask or steer suggestions…'
        }
        value={state.draft}
        onChange={(e) => model.edit(e.target.value)}
        onKeyDown={(e) => {
          if (composerAction(e.key, e.shiftKey, e.nativeEvent.isComposing) !== 'submit') return
          e.preventDefault()
          void model.submit()
        }}
      />

      <div className="composer-actions" role="group" aria-label="Chat tools">
        <OverlayButton variant="icon" disabled aria-label="Attach image">
          <Glyph name="image" />
        </OverlayButton>
        <OverlayButton variant="icon" disabled aria-label="Paste image">
          <Glyph name="paste" />
        </OverlayButton>
        <OverlayButton className="grab" size="sm" {...navigation.trigger('capture')}>
          <IconScreen />
          {screen.state.attaching ? '…' : 'Grab'} <span aria-hidden="true">⌄</span>
        </OverlayButton>
        <OverlayTip text="Add note or manage pins">
          <OverlayButton
            variant="icon"
            disabled={!chat.snapshot}
            aria-label="Add note"
            {...navigation.trigger('pins')}
          >
            <Glyph name="note" />
            {!!chat.snapshot?.steering.pins.length && (
              <span className="pin-count">{chat.snapshot.steering.pins.length}</span>
            )}
          </OverlayButton>
        </OverlayTip>
        <OverlayTip text="Pin current suggestion">
          <OverlayButton
            variant="icon"
            disabled={!chat.snapshot || !selection.trim() || chat.pending}
            aria-label="Pin current suggestion"
            onClick={() => void chat.add(selection)}
          >
            <Glyph name="pin" />
          </OverlayButton>
        </OverlayTip>
        <OverlayButton variant="icon" disabled aria-label="Attach document">
          <IconContext />
        </OverlayButton>
        <OverlayButton variant="icon" disabled aria-label="Attach slide">
          <Glyph name="slide" />
        </OverlayButton>
        <OverlayTip text="Meeting context (Ctrl+6)">
          <OverlayButton
            variant="icon"
            aria-label="Meeting context"
            {...navigation.trigger('context')}
          >
            <Glyph name="layers" />
          </OverlayButton>
        </OverlayTip>
        <OverlayButton
          variant="primary"
          aria-label="Send"
          className="composer-send"
          busy={state.pending}
          disabled={!model.canSend}
          onClick={() => void model.submit()}
        >
          <Glyph name="send" />
        </OverlayButton>
      </div>
    </div>
  )
}
