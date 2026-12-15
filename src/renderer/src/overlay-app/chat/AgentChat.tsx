import { OverlayComposer } from './composer/OverlayComposer'
import type { OverlayComposerModel } from './composer/useOverlayComposer'

import { IconAsk } from '../controls/overlay-icons'

import type { OverlayNavigationModel } from '../shell/navigation/useOverlayNavigation'

export function AgentChat({
  composer,
  navigation,
}: {
  composer: OverlayComposerModel
  navigation: OverlayNavigationModel
}) {
  return (
    <section aria-label="Agent chat" className="agent-chat">
      <div className="pane-head">
        <IconAsk />
        Agent chat
      </div>
      <div className="chat-thread" role="log" aria-label="Chat thread" tabIndex={0}>
        {composer.screen.state.error || composer.state.error ? (
          <p className="ov-message ov-message--error" role="alert">
            {composer.screen.state.error || composer.state.error}
          </p>
        ) : (
          <p className="ov-empty">Answers appear in Suggestions.</p>
        )}
      </div>
      <OverlayComposer model={composer} navigation={navigation} />
    </section>
  )
}
