import { OverlayComposer } from './composer/OverlayComposer'
import type { OverlayComposerModel } from './composer/useOverlayComposer'
import { IconAsk } from '../controls/overlay-icons'
import { OverlayButton } from '../controls/OverlayButton'
import type { OverlayNavigationModel } from '../shell/navigation/useOverlayNavigation'
import type { MeetingChatModel } from './useMeetingChat'
import { ChatThread } from './ChatThread'

export function AgentChat({
  composer,
  navigation,
  chat,
  selection,
}: {
  composer: OverlayComposerModel
  navigation: OverlayNavigationModel
  chat: MeetingChatModel
  selection: string
}) {
  return (
    <section aria-label="Agent chat" className="agent-chat">
      <div className="pane-head">
        <IconAsk /> Agent chat
        {chat.failed ? (
          <OverlayButton size="sm" onClick={chat.retry}>
            Retry loading chat
          </OverlayButton>
        ) : (
          <span className="chat-disclosure">Chat steers suggestions · Chat isn’t saved</span>
        )}
      </div>
      <ChatThread
        key={composer.meetingId}
        turns={chat.snapshot?.turns ?? []}
        error={composer.state.error || composer.attachment.state.error || chat.error}
      />
      <OverlayComposer model={composer} navigation={navigation} chat={chat} selection={selection} />
    </section>
  )
}
