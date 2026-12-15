import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import {
  addChatPin,
  clearSteering,
  getChat,
  removeChatPin,
  sendChat,
  subscribeChat,
} from '../../services/meetings'
import { sendToOverlay } from '../../windows/overlay-window'
import { overlayOnly as overlayOnlyFor } from '../overlay-only'
import { requireId } from '../validate'
import { requireChatPin, requireChatPinRemove, requireChatSend } from './chat-validation'

// Agent Chat: overlay-only commands and events. Handlers check the sender, validate and
// delegate to the meetings facade; chat text never leaves main except back to the overlay.

const overlayOnly = <T>(handler: (raw: unknown) => T) =>
  overlayOnlyFor('Agent Chat is only available in the overlay.', handler)

/** Registers the chat handlers and forwards chat events to the overlay for the app's lifetime;
 *  returns the unsubscribe for teardown. */
export function registerChatIpc(): () => void {
  ipcMain.handle(
    IPC.ChatGet,
    overlayOnly((id) => getChat(requireId(id, 'meetingId'))),
  )
  ipcMain.handle(
    IPC.ChatSend,
    overlayOnly((raw) => sendChat(requireChatSend(raw))),
  )
  ipcMain.handle(
    IPC.ChatSteeringClear,
    overlayOnly((id) => clearSteering(requireId(id, 'meetingId'))),
  )
  ipcMain.handle(
    IPC.ChatPinAdd,
    overlayOnly((raw) => addChatPin(requireChatPin(raw))),
  )
  ipcMain.handle(
    IPC.ChatPinRemove,
    overlayOnly((raw) => removeChatPin(requireChatPinRemove(raw))),
  )
  return subscribeChat((event) => sendToOverlay(IPC.ChatEvent, event))
}
