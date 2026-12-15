import { OverlayButton } from '../controls/OverlayButton'
import { Glyph } from '../controls/overlay-icons'
import { AudienceButton } from './AudienceButton'
import { canRequestDetail, findStored } from './manual-requests'
import type { ManualRequestsModel } from './useManualRequests'
import type { OverlaySuggestionsModel } from './useOverlaySuggestions'

export function AnswerActions({
  model,
  manual,
  live,
  close,
}: {
  model: OverlaySuggestionsModel
  manual: ManualRequestsModel
  live: boolean
  close: () => void
}) {
  const { selected, items } = model
  const source = findStored(items, selected?.sourceSuggestionId)
  const busy = model.requestedInFlight || manual.pending
  return (
    <div className="suggestion-actions" onClick={close}>
      <AudienceButton manual={manual} active={live} requestBusy={busy} />
      {canRequestDetail(selected) && (
        <OverlayButton
          size="sm"
          variant="quiet"
          disabled={!live || busy}
          onClick={() => void manual.request('detail')}
        >
          More detail
        </OverlayButton>
      )}
      {source && (
        <OverlayButton size="sm" variant="quiet" onClick={() => model.select(source.suggestionId)}>
          Back to source
        </OverlayButton>
      )}
      <OverlayButton
        size="sm"
        className="answer-now"
        disabled={!live}
        onClick={() => void manual.answerNow()}
      >
        <Glyph name="bolt" />
        Answer now
      </OverlayButton>
    </div>
  )
}
