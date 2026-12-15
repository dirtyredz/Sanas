import { useEffect, useState } from 'react'
import type { MeetingChatModel } from '../chat/useMeetingChat'
import { OverlayButton } from '../controls/OverlayButton'
import type { OverlayNavigationModel } from '../shell/navigation/useOverlayNavigation'
import { IconAnswer } from '../controls/overlay-icons'

export function SteeringChip({
  chat,
  navigation,
}: {
  chat: MeetingChatModel
  navigation: OverlayNavigationModel
}) {
  const instruction = chat.snapshot?.steering.instruction
  const count = chat.snapshot?.steering.pins.length ?? 0
  const [now, setNow] = useState(Date.now)
  const expanded = navigation.popover === 'steering'
  const active = instruction && instruction.expiresAt > now
  const { close } = navigation
  useEffect(() => {
    if (!active) {
      if (expanded) close()
      return
    }
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active, expanded, close, instruction?.expiresAt])
  if (!active) return null
  return (
    <div className="steering-chip">
      <OverlayButton variant="quiet" size="sm" {...navigation.trigger('steering')}>
        <IconAnswer /> Steering <strong>{instruction.text}</strong>
        {count > 0 && <span>{count} pinned</span>}
      </OverlayButton>
      <OverlayButton
        variant="quiet"
        size="sm"
        aria-label="Clear steering"
        disabled={chat.pending}
        onClick={() => void chat.clear()}
      >
        ×
      </OverlayButton>
      {expanded && (
        <div
          className="ov-popover"
          role="dialog"
          id="ov-steering"
          aria-label="Active steering"
          tabIndex={-1}
        >
          <strong>
            Steering · {Math.ceil((instruction.expiresAt - now) / 1000)}s left · {count} pinned
          </strong>
          <div>{instruction.text}</div>
          {instruction.shortened && <small>Only the text above steers later answers.</small>}
          <small>
            Chat and pins end with this meeting. Suggestions are saved and may reflect them.
          </small>
          <OverlayButton size="sm" disabled={chat.pending} onClick={() => void chat.clear()}>
            Clear steering
          </OverlayButton>
        </div>
      )}
    </div>
  )
}
