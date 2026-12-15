import { CHAT_MESSAGE_MAX_CHARS } from '@shared/live-controls/chat'
import type { MeetingChatModel } from '../useMeetingChat'
import { OverlayTip } from '../../controls/OverlayTip'
import { OverlayButton } from '../../controls/OverlayButton'
import { OverlayTextArea } from '../../controls/OverlayTextArea'
import { composerAction, pasteImage } from './composer-state'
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
  const { state, attachment, meetingId } = model
  const attached = attachment.state.draft
  const paste = () => model.attach({ source: 'clipboard' })
  function replace() {
    switch (attached?.source) {
      case 'file':
        return navigation.trigger('image').onClick()
      case 'window':
        return navigation.trigger('windows').onClick()
      case 'screen':
        return navigation.trigger('capture').onClick()
      case 'clipboard':
        paste()
    }
  }
  return (
    <div className="overlay-composer">
      {attached && (
        <figure className="composer-attachment">
          <img src={attached.thumbnail} alt="" />
          <span className="attachment-source">{attached.source}</span>
          <figcaption>{attached.label}</figcaption>
          <OverlayButton
            size="sm"
            variant="quiet"
            aria-label="Replace attachment"
            disabled={!model.canAttach}
            onClick={replace}
          >
            <span className="replace-label">Replace</span>
            <span className="replace-icon">↻</span>
          </OverlayButton>
          <OverlayButton
            size="sm"
            variant="quiet"
            aria-label="Remove attachment"
            disabled={!model.canAttach}
            onClick={() => void attachment.remove()}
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
              ? 'Ask about this image…'
              : 'Ask or steer suggestions…'
        }
        value={state.draft}
        onPaste={(event) => pasteImage(event, paste)}
        onChange={(e) => model.edit(e.target.value)}
        onKeyDown={(e) => {
          if (composerAction(e.key, e.shiftKey, e.nativeEvent.isComposing) !== 'submit') return
          e.preventDefault()
          void model.submit()
        }}
      />

      <div className="composer-actions" role="group" aria-label="Chat tools">
        <OverlayTip text="Attach image">
          <OverlayButton
            variant="icon"
            disabled={!model.canAttach}
            aria-label="Attach image"
            {...navigation.trigger('image')}
          >
            <Glyph name="image" />
          </OverlayButton>
        </OverlayTip>
        <OverlayTip text="Paste image (Ctrl+V)">
          <OverlayButton
            variant="icon"
            disabled={!model.canAttach}
            aria-label="Paste image"
            onClick={paste}
          >
            <Glyph name="paste" />
          </OverlayButton>
        </OverlayTip>
        <OverlayButton className="grab" size="sm" {...navigation.trigger('capture')}>
          <IconScreen />
          {attachment.state.attaching ? '…' : 'Grab'} <span aria-hidden="true">⌄</span>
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
        <OverlayTip text="Attach document · coming soon">
          <OverlayButton variant="icon" disabled aria-label="Attach document · coming soon">
            <IconContext />
          </OverlayButton>
        </OverlayTip>
        <OverlayTip text="Attach slide · coming soon">
          <OverlayButton variant="icon" disabled aria-label="Attach slide · coming soon">
            <Glyph name="slide" />
          </OverlayButton>
        </OverlayTip>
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
