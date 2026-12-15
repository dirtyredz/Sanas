import { BrowserWindow, screen, type Rectangle, type WebContents } from 'electron'
import { IPC } from '@shared/ipc'
import type { OverlayResizeRequest } from '@shared/types'
import { loadSettings, saveSettings } from '../config/settings'
import { createAppWindow, loadAppPage } from './app-window'
import { fitOverlayBounds, resizeOverlayBounds } from './overlay-bounds'

let overlay: BrowserWindow | null = null
let rendererReady = false
let pendingCompose = false
let saveBoundsTimer: ReturnType<typeof setTimeout> | null = null
const MIN_WIDTH = 280
const MIN_HEIGHT = 230

function fitCurrentBounds(saved: Rectangle | null | undefined): Rectangle {
  return fitOverlayBounds(
    saved,
    screen.getAllDisplays().map((d) => d.workArea),
    screen.getPrimaryDisplay().workArea,
    { width: MIN_WIDTH, height: MIN_HEIGHT },
  )
}

/** A display was unplugged or rearranged while running: pull the overlay back on-screen. */
function reclampOverlay(): void {
  if (!overlay || overlay.isDestroyed()) return
  const current = overlay.getBounds()
  const fit = fitCurrentBounds(current)
  if (
    fit.x !== current.x ||
    fit.y !== current.y ||
    fit.width !== current.width ||
    fit.height !== current.height
  ) {
    overlay.setBounds(fit)
  }
}

function createOverlay(): BrowserWindow {
  rendererReady = false
  // Saved bounds outlive monitors: validate against what is connected now (the fallback is
  // not persisted until the user moves/resizes the overlay).
  const fit = fitCurrentBounds(loadSettings().overlayBounds)
  overlay = createAppWindow({
    window: {
      ...fit,
      show: false,
      frame: false,
      transparent: true,
      // Electron does not support native resizing for transparent windows; renderer grips
      // drive the programmatic resize path below instead.
      resizable: false,
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      skipTaskbar: true,
      title: 'Sanas Overlay',
    },
  })

  overlay.setContentProtection(true)
  // 'screen-saver' level floats above most fullscreen apps on Windows (see GOTCHAS.md).
  overlay.setAlwaysOnTop(true, 'screen-saver')
  overlay.setOpacity(clampOpacity(loadSettings().overlayOpacity))
  screen.on('display-removed', reclampOverlay)
  screen.on('display-metrics-changed', reclampOverlay)
  overlay.on('closed', () => {
    overlay = null
    screen.removeListener('display-removed', reclampOverlay)
    screen.removeListener('display-metrics-changed', reclampOverlay)
  })

  // remember where the user parks it (debounced — move fires continuously). The write is
  // wrapped because this runs from a timer: an unwritable settings file would otherwise
  // take the whole app down for the sake of remembering a window position.
  const persistBounds = (): void => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer)
    saveBoundsTimer = setTimeout(() => {
      if (!overlay || overlay.isDestroyed()) return
      try {
        saveSettings({ overlayBounds: overlay.getBounds() })
      } catch (e) {
        console.warn('[sanas] could not save the overlay position:', e)
      }
    }, 500)
  }
  overlay.on('moved', persistBounds)
  overlay.on('resized', persistBounds)

  void loadAppPage(overlay, 'overlay.html')
  return overlay
}

function clampOpacity(o: number): number {
  return Math.min(1, Math.max(0.4, Number.isFinite(o) ? o : 1))
}

/** Where the overlay sits, even while hidden or ghosted; null when it has no window. Screen
 *  capture uses it to pick the display under the overlay. */
export function overlayBounds(): Rectangle | null {
  return overlay && !overlay.isDestroyed() ? overlay.getBounds() : null
}

/** The overlay as the owner of a modal dialog (the image picker), so the dialog is not
 *  hidden behind the always-on-top overlay; null when it has no window. */
export function overlayDialogParent(): BrowserWindow | null {
  return overlay && !overlay.isDestroyed() ? overlay : null
}

/** True only for the overlay's own renderer: overlay-only commands (Agent Chat) refuse every
 *  other window. */
export function isOverlaySender(sender: WebContents): boolean {
  return !!overlay && !overlay.isDestroyed() && overlay.webContents === sender
}

/** Sends to the overlay alone, if it exists. Never creates, shows or focuses it (passive
 *  reveal and content protection stay as they are); a renderer being torn down is ignored. */
export function sendToOverlay(channel: string, payload: unknown): void {
  if (!overlay || overlay.isDestroyed()) return
  try {
    overlay.webContents.send(channel, payload)
  } catch {
    // renderer going away: it fetches a fresh snapshot when it comes back
  }
}

/** Live-applies opacity when settings change (no-op if overlay not open). */
export function applyOverlayOpacity(opacity: number): void {
  if (overlay && !overlay.isDestroyed()) overlay.setOpacity(clampOpacity(opacity))
}

/** Programmatic resize path for transparent windows, which have no native resize border. */
export function resizeOverlay(request: OverlayResizeRequest): void {
  if (!overlay || overlay.isDestroyed()) return

  const bounds = overlay.getBounds()
  const workArea = screen.getDisplayMatching(bounds).workArea
  overlay.setBounds(
    resizeOverlayBounds(bounds, workArea, request, { width: MIN_WIDTH, height: MIN_HEIGHT }),
  )
}

let clickThrough = false

/** Ghost mode: overlay stays visible but mouse events pass through to the app
 *  underneath. The overlay hotkey restores interactivity (see toggleOverlay). */
export function setClickThrough(on: boolean): void {
  clickThrough = on
  if (overlay && !overlay.isDestroyed()) {
    overlay.setIgnoreMouseEvents(on, { forward: true })
    overlay.webContents.send(IPC.OverlayGhostState, on)
  }
}

export function toggleOverlay(): void {
  if (!overlay || overlay.isDestroyed()) {
    createOverlay().once('ready-to-show', () => overlay?.showInactive())
    return
  }
  // ghost mode active → the hotkey un-ghosts instead of hiding (the only way
  // back, since the window itself no longer receives clicks)
  if (clickThrough) {
    setClickThrough(false)
    overlay.showInactive()
    return
  }
  if (overlay.isVisible()) overlay.hide()
  else overlay.showInactive()
}

/** Hides the overlay (kept alive for a quick re-show). Called when a meeting stops;
 *  pausing does not hide it. */
export function hideOverlay(): void {
  if (overlay && !overlay.isDestroyed() && overlay.isVisible()) overlay.hide()
}

export function showOverlay(): void {
  if (!overlay || overlay.isDestroyed()) {
    createOverlay().once('ready-to-show', () => overlay?.showInactive())
    return
  }
  if (!overlay.isVisible()) overlay.showInactive()
}

/** Explicit typing is the only display path that takes foreground focus. */
export function activateComposer(): void {
  pendingCompose = true
  if (!overlay || overlay.isDestroyed()) createOverlay()
  setClickThrough(false)
  overlay!.show()
  overlay!.focus()
  deliverCompose()
}
function deliverCompose(): void {
  if (!pendingCompose || !rendererReady || !overlay || overlay.isDestroyed()) return
  pendingCompose = false
  overlay.webContents.send(IPC.ComposeFocus)
}
export function composerReady(): void {
  rendererReady = true
  deliverCompose()
}
export function releaseOverlayFocus(): void {
  overlay?.blur()
}
