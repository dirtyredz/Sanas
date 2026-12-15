import {
  CHAT_STORED_ATTACHMENT_LABEL_MAX_CHARS,
  CHAT_STORED_REPLY_MAX_CHARS,
  type ChatTurn,
} from '@shared/live-controls/chat'
import { insertChatMessage } from '../../../../db/repos/meeting/meeting-chat-messages'

/** Where MeetingChat keeps messages beyond the live thread. Text only: an attachment is stored
 *  as its source and label, never the image. */
export interface ChatStore {
  /** An admitted owner message (it joined the thread). */
  ownerMessage(meetingId: number, turn: ChatTurn): void
  /** A turn reached its final state; its reply is final text, never a streaming partial. */
  agentMessage(meetingId: number, turn: ChatTurn): void
}

/** The database-backed store. A failed write is logged and never breaks the live chat. */
export function createDbChatStore(now: () => number): ChatStore {
  const safely = (write: () => void): void => {
    try {
      write()
    } catch (e) {
      console.warn('[sanas] could not store chat message:', e)
    }
  }
  return {
    ownerMessage(meetingId, turn) {
      safely(() =>
        insertChatMessage(meetingId, {
          turnId: turn.id,
          role: 'owner',
          text: turn.ownerText,
          createdAt: turn.sentAt,
          ...(turn.attachment
            ? {
                attachment: {
                  source: turn.attachment.source,
                  label: turn.attachment.label.slice(0, CHAT_STORED_ATTACHMENT_LABEL_MAX_CHARS),
                },
              }
            : {}),
        }),
      )
    },
    agentMessage(meetingId, turn) {
      const { status } = turn
      if (!turn.reply || status === 'streaming') return
      safely(() =>
        insertChatMessage(meetingId, {
          turnId: turn.id,
          role: 'agent',
          text: turn.reply.slice(0, CHAT_STORED_REPLY_MAX_CHARS),
          createdAt: now(),
          status,
        }),
      )
    },
  }
}
