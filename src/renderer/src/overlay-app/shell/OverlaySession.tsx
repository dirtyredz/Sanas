import { useMeetingState } from '../../lib/meeting/useMeetingState'
import { useCaptureStatus } from '../capture/useCaptureStatus'
import { useOverlaySettings } from '../layout/useOverlaySettings'
import { useManualRequests } from '../suggestions/useManualRequests'
import { useOverlaySuggestions } from '../suggestions/useOverlaySuggestions'
import { useSuggestionVisibilityAck } from '../suggestions/useSuggestionVisibilityAck'
import { useMeetingChat } from '../chat/useMeetingChat'
import { useOverlayComposer } from '../chat/composer/useOverlayComposer'
import { useAnswerEveryQuestion } from './AnswerEveryQuestion'
import { useComposerActivation } from './navigation/useComposerActivation'
import { useOverlayNavigation } from './navigation/useOverlayNavigation'
import { OverlayShell } from './OverlayShell'
import { useOverlayWindowState } from './useOverlayWindowState'

export type OverlaySessionModel = ReturnType<typeof useOverlaySessionModel>

/** Every overlay controller, composed once and kept mounted for the window's lifetime. Views
 *  below receive these models as props and own no subscriptions or request policy. */
function useOverlaySessionModel() {
  const state = useMeetingState()
  const meetingId = state.meetingId
  const active = state.status === 'live' || state.status === 'paused'
  const settings = useOverlaySettings()
  const windowState = useOverlayWindowState()

  const suggestions = useOverlaySuggestions(meetingId)
  useSuggestionVisibilityAck(suggestions.items, suggestions.selected)
  const manual = useManualRequests(
    meetingId,
    suggestions.items,
    suggestions.selected,
    suggestions.select,
  )
  const chat = useMeetingChat(meetingId)
  const composer = useOverlayComposer(meetingId, suggestions.requestedInFlight || manual.pending)
  const capture = useCaptureStatus(meetingId, suggestions.requestedInFlight)
  const answerEveryQuestion = useAnswerEveryQuestion(meetingId)
  const navigation = useOverlayNavigation(meetingId, suggestions.scrollRef, composer.inputRef)
  useComposerActivation(
    navigation.close,
    composer.inputRef,
    meetingId !== null && !composer.state.pending,
  )
  return {
    meeting: state,
    meetingId,
    active,
    settings,
    windowState,
    navigation,
    suggestions,
    manual,
    chat,
    composer,
    capture,
    answerEveryQuestion,
  }
}

export function OverlaySession(): React.JSX.Element {
  return <OverlayShell session={useOverlaySessionModel()} />
}
