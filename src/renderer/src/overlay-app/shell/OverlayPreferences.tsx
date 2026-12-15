import type { OverlaySettingsModel } from '../layout/useOverlaySettings'
import { AnswerEveryQuestion, type AnswerEveryQuestionModel } from './AnswerEveryQuestion'
import { LOCAL_SHORTCUTS } from '../../lib/overlay-shortcuts'

/** The preferences popover: whole-window opacity (Electron's, synced with Settings), this
 *  meeting's Answer every question, and the local shortcuts. It scrolls inside the window.
 *  Escape (handled by navigation) closes it and restores the trigger's focus. */
export function OverlayPreferences({
  settings,
  answerEveryQuestion,
}: {
  settings: OverlaySettingsModel
  answerEveryQuestion: AnswerEveryQuestionModel
}): React.JSX.Element {
  const percent = Math.round(settings.overlayOpacity * 100)
  return (
    <>
      <label className="ov-range">
        <span className="ov-range-label">Opacity</span>
        <input
          type="range"
          min="0.4"
          max="1"
          step="0.05"
          value={settings.overlayOpacity}
          aria-valuetext={`${percent}%`}
          onChange={(event) => settings.changeOpacity(Number(event.target.value))}
        />
        <span className="ov-range-value">{percent}%</span>
      </label>
      {answerEveryQuestion.meetingId !== null ? (
        <AnswerEveryQuestion model={answerEveryQuestion} />
      ) : (
        <p className="ov-message">Answer every question is set per meeting.</p>
      )}
      <div className="preferences-shortcuts">
        <p className="ov-field-label">While the overlay is focused</p>
        <dl>
          {LOCAL_SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys}>
              <dt>
                <kbd>{shortcut.keys}</kbd>
              </dt>
              <dd>{shortcut.action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  )
}
