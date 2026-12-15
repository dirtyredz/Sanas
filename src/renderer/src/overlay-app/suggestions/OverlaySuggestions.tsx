import type { MeetingState } from '@shared/types'
import { suggestionArrivalLabel, suggestionLabel } from '@shared/suggestion/suggestion-label'
import { SuggestionContent } from '../../lib/suggestions/SuggestionContent'
import { OverlayButton } from '../controls/OverlayButton'
import { IconAnswer, IconMore } from '../controls/overlay-icons'
import { OpenSanasButton } from '../controls/OpenSanasButton'
import { AnswerActions } from './AnswerActions'
import type { ManualRequestsModel } from './useManualRequests'
import type { OverlaySuggestionsModel } from './useOverlaySuggestions'

import type { OverlayNavigationModel } from '../shell/navigation/useOverlayNavigation'
import type { MeetingChatModel } from '../chat/useMeetingChat'
import { SteeringChip } from './SteeringChip'

export function OverlaySuggestions({
  model,
  chat,
  manual,
  live,
  status,
  navigation,
}: {
  chat: MeetingChatModel
  model: OverlaySuggestionsModel
  manual: ManualRequestsModel
  live: boolean
  status: MeetingState['status']
  navigation: OverlayNavigationModel
}) {
  const { selected, latest, selectedIndex, items } = model
  const actions = (
    <AnswerActions model={model} manual={manual} live={live} close={navigation.close} />
  )
  return (
    <section className="overlay-suggestion" aria-label="Suggestions">
      <div className="pane-head">
        <IconAnswer />
        Suggestions
        {selected?.streaming && <span className="updating">Updating</span>}
        {model.hasNewAnswer && latest && (
          <OverlayButton
            size="sm"
            className="new-answer"
            aria-label={suggestionArrivalLabel(latest) + ' · Latest'}
            data-target-id={latest.suggestionId}
            onClick={() => model.select(latest.suggestionId)}
          >
            Latest
          </OverlayButton>
        )}
        <span className="suggestion-nav" role="group" aria-label="Answer history">
          <OverlayButton
            variant="icon"
            aria-label="Previous answer"
            disabled={selectedIndex <= 0}
            data-target-id={items[selectedIndex - 1]?.suggestionId}
            onClick={() => model.select(items[selectedIndex - 1].suggestionId)}
          >
            ‹
          </OverlayButton>
          <span className="suggestion-index">
            {selectedIndex + 1} / {items.length}
          </span>
          <OverlayButton
            variant="icon"
            aria-label="Next answer"
            disabled={selectedIndex < 0 || selectedIndex >= items.length - 1}
            data-target-id={items[selectedIndex + 1]?.suggestionId}
            onClick={() => model.select(items[selectedIndex + 1].suggestionId)}
          >
            ›
          </OverlayButton>
        </span>
        <OverlayButton
          variant="icon"
          className="actions-trigger"
          aria-label="Suggestion actions"
          {...navigation.trigger('actions')}
        >
          <IconMore />
        </OverlayButton>
      </div>
      <SteeringChip chat={chat} navigation={navigation} />
      {navigation.popover === 'actions' && (
        <div
          id="ov-actions"
          className="ov-popover"
          role="dialog"
          tabIndex={-1}
          aria-label="Suggestion actions"
        >
          {actions}
        </div>
      )}
      <div
        className="suggestion-content"
        data-answer-id={selected?.suggestionId}
        ref={model.scrollRef}
        onScroll={model.onScroll}
        tabIndex={0}
      >
        {manual.notice && (
          <p className="ov-message" role="status">
            {manual.notice}
          </p>
        )}
        {model.earlierContext && <span className="ov-badge">Earlier context</span>}
        {selected && (
          <span
            className={
              (selected.manualKind && !selected.chatTurnId) || selected.purpose === 'next-point'
                ? 'suggestion-label'
                : 'ov-visually-hidden'
            }
          >
            {suggestionLabel(selected)}
          </span>
        )}
        {selected?.error && <p className="ov-message ov-message--error">{selected.error}</p>}
        {selected && !selected.error && (
          <SuggestionContent text={selected.text} manualKind={selected.manualKind} />
        )}
        {!selected && (
          <div className="suggestion-empty">
            {status === 'error' ? (
              <p>Listening stopped. Check meeting status.</p>
            ) : live ? (
              <p>
                {status === 'paused'
                  ? 'Paused. Answer now and Ask still work.'
                  : 'Listening for key moments — or press Answer now.'}
              </p>
            ) : (
              <>
                <p>Start a meeting in Sanas.</p>
                <OpenSanasButton variant="secondary" />
                <p>Suggestions appear here during your meeting.</p>
              </>
            )}
          </div>
        )}
      </div>

      {actions}
    </section>
  )
}
