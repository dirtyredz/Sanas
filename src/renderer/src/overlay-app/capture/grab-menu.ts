import type { DisplayChoice, WindowChoice } from '@shared/live-controls/capture'
import type { Acquisition } from './useCaptureDraft'

export interface GrabChoice {
  label: string
  choice: Acquisition
}
export function otherDisplays(displays: DisplayChoice[]): GrabChoice[] {
  return displays.length > 1
    ? displays
        .filter((d) => !d.isDefault)
        .map((d) => ({ label: d.label, choice: { source: 'screen', displayId: d.id } }))
    : []
}
export function windowChoices(windows: WindowChoice[]): GrabChoice[] {
  return windows.map(({ title, token }) => ({ label: title, choice: { source: 'window', token } }))
}
