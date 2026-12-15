import type { BrowserWindow, Rectangle } from 'electron'
import type { DisplayChoice, WindowChoice } from '@shared/live-controls/capture'
import {
  captureDisplay,
  displayLabel,
  electronDesktop,
  targetDisplay,
  type CaptureDisplay,
  type DesktopDeps,
} from './desktop'
import { acquired, type AcquiredCapture } from './encode'
import { electronImageInput, electronWindowSources } from './electron-inputs'
import { createImageInput, type ImageInput } from './image-input'
import { WindowSources, type WindowSourceDeps } from './window-sources'

// The Electron-bound screen capture used by the meeting: pick a display (the one under the
// overlay unless the owner chose another) or a listed window, capture it within the deadline,
// encode it for the assistant and derive the overlay thumbnail. The captured image is dropped
// as soon as this returns; only the encoded copy and thumbnail remain.

export type { AcquiredCapture } from './encode'

export interface ScreenCapture {
  /** The default display (under the overlay, else under the cursor). Synchronous. */
  target(): CaptureDisplay
  /** The connected display `id`; throws when it is no longer connected. */
  display(id: number): CaptureDisplay
  displays(): DisplayChoice[]
  acquire(display: CaptureDisplay): Promise<AcquiredCapture>
  windows(): Promise<WindowChoice[]>
  acquireWindow(token: string): Promise<AcquiredCapture>
  /** Forget listed windows (the meeting changed). */
  clearWindows(): void
}

let rehearsalDesktop: DesktopDeps | undefined

export function installRehearsalDesktop(desktop: DesktopDeps): void {
  if (!process.argv.includes('--rehearsal')) throw new Error('Rehearsal mode required')
  rehearsalDesktop = desktop
}

export function createScreenCapture(
  overlayBounds: () => Rectangle | null,
  deps?: DesktopDeps,
  windowDeps?: WindowSourceDeps,
): ScreenCapture {
  const desktop = deps ?? rehearsalDesktop ?? electronDesktop(overlayBounds)
  let windows: WindowSources | undefined
  const windowSources = (): WindowSources =>
    (windows ??= new WindowSources(windowDeps ?? electronWindowSources()))
  return {
    target: () => targetDisplay(desktop),
    display: (id) => {
      const display = desktop.allDisplays().find((d) => d.id === id)
      if (!display) throw new Error('That screen is no longer connected — choose another.')
      return display
    },
    displays: () => {
      const current = targetDisplay(desktop).id
      return desktop
        .allDisplays()
        .map((d) => ({ id: d.id, label: displayLabel(d), isDefault: d.id === current }))
    },
    acquire: async (display) => {
      const captured = await captureDisplay(desktop, display)
      return acquired(captured.image, 'screen', captured.display)
    },
    windows: () => windowSources().list(),
    acquireWindow: (token) => windowSources().acquire(token),
    clearWindows: () => windows?.clear(),
  }
}

/** Image files and the clipboard, with main's picker modal to `parent` (image-input.ts). */
export function createImageAttachments(parent: () => BrowserWindow | null): ImageInput {
  return createImageInput(electronImageInput(parent))
}
