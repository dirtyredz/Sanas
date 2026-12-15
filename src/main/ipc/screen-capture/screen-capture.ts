import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { IPC } from '@shared/ipc'
import {
  attachClipboardImage,
  attachImageFile,
  attachScreen,
  attachWindow,
  captureScreen,
  captureStatus,
  discardScreen,
  listCaptureDisplays,
  listCaptureWindows,
  screenRendererGone,
} from '../../services/meetings'
import { overlayOnly } from '../overlay-only'
import { requireId } from '../validate'
import {
  optionalDisplayId,
  requireCaptureToken,
  requireWindowToken,
} from './screen-capture-validation'

// Capture screen and the composer attachment (grab a screen or window, pick an image file,
// paste an image). Handlers validate and delegate; desktop capture, files, the clipboard,
// image bytes and the provider call stay in main. Attachment commands are overlay-only.

const REFUSAL = 'Attachments are only available in the overlay.'

/** Renderers that hold (or held) a composer draft: their destruction drops every draft. */
const draftHolders = new WeakSet<WebContents>()

function holdsDrafts(sender: WebContents): void {
  if (draftHolders.has(sender)) return
  draftHolders.add(sender)
  sender.once('destroyed', screenRendererGone)
}

/** An overlay-only command that may create a draft. */
function attaching<A extends unknown[], T>(
  handler: (...args: A) => T,
): (event: IpcMainInvokeEvent, ...args: A) => T {
  const guarded = overlayOnly(REFUSAL, handler)
  return (event, ...args) => {
    const result = guarded(event, ...args)
    holdsDrafts(event.sender)
    return result
  }
}

export function registerScreenCaptureIpc(): void {
  ipcMain.handle(IPC.ScreenCapture, (_e, meetingId: unknown) =>
    captureScreen(requireId(meetingId, 'meetingId')),
  )
  ipcMain.handle(
    IPC.ScreenCaptureAttach,
    attaching((meetingId: unknown, displayId?: unknown) =>
      attachScreen(requireId(meetingId, 'meetingId'), optionalDisplayId(displayId)),
    ),
  )
  ipcMain.handle(
    IPC.ScreenCaptureAttachWindow,
    attaching((meetingId: unknown, token: unknown) =>
      attachWindow(requireId(meetingId, 'meetingId'), requireWindowToken(token)),
    ),
  )
  ipcMain.handle(
    IPC.ScreenCaptureAttachFile,
    attaching((meetingId: unknown) => attachImageFile(requireId(meetingId, 'meetingId'))),
  )
  ipcMain.handle(
    IPC.ScreenCaptureAttachClipboard,
    attaching((meetingId: unknown) => attachClipboardImage(requireId(meetingId, 'meetingId'))),
  )
  ipcMain.handle(
    IPC.ScreenCaptureDisplays,
    overlayOnly(REFUSAL, (meetingId: unknown) =>
      listCaptureDisplays(requireId(meetingId, 'meetingId')),
    ),
  )
  ipcMain.handle(
    IPC.ScreenCaptureWindows,
    overlayOnly(REFUSAL, (meetingId: unknown) =>
      listCaptureWindows(requireId(meetingId, 'meetingId')),
    ),
  )
  ipcMain.handle(
    IPC.ScreenCaptureDiscard,
    overlayOnly(REFUSAL, (meetingId: unknown, token: unknown) =>
      discardScreen(requireId(meetingId, 'meetingId'), requireCaptureToken(token)),
    ),
  )
  ipcMain.handle(IPC.ScreenCaptureStatusGet, () => captureStatus())
}
