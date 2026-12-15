import { useState } from 'react'
import { OverlayTextArea } from '../../controls/OverlayTextArea'
import { OverlayButton } from '../../controls/OverlayButton'
import type { MeetingChatModel } from '../useMeetingChat'

export function PinPopover({ chat, close }: { chat: MeetingChatModel; close: () => void }) {
  const [note, setNote] = useState('')
  const pins = chat.snapshot?.steering.pins ?? []
  return (
    <div
      className="ov-popover pin-popover"
      role="dialog"
      id="ov-pins"
      aria-label="Pinned context"
      tabIndex={-1}
    >
      <div className="context-head">
        <strong>Pinned for this meeting</strong>
        <OverlayButton size="sm" onClick={close}>
          Done
        </OverlayButton>
      </div>
      {pins.map((pin, i) => (
        <div className="context-actions" key={pin.id}>
          <span>{pin.text}</span>
          <OverlayButton
            size="sm"
            disabled={chat.pending}
            aria-label={'Remove pin ' + (i + 1)}
            onClick={() => void chat.remove(pin.id)}
          >
            Remove
          </OverlayButton>
        </div>
      ))}
      <OverlayTextArea
        rows={2}
        label="Add a note"
        value={note}
        readOnly={chat.pending}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="context-actions">
        <small>{chat.remaining - note.trim().length} characters left</small>
        <OverlayButton
          size="sm"
          variant="primary"
          disabled={
            !note.trim() || !chat.snapshot || chat.pending || note.trim().length > chat.remaining
          }
          onClick={async () => {
            if (await chat.add(note)) setNote('')
          }}
        >
          Pin note
        </OverlayButton>
      </div>
      {chat.error && <div role="alert">{chat.error}</div>}
    </div>
  )
}
