import { getDb } from '../../index'
import { CHAT_STORED_MAX_MESSAGES } from '@shared/live-controls/chat'
import type { AttachmentSource } from '@shared/live-controls/capture'

export interface ChatMessageRow {
  turnId: number
  role: 'owner' | 'agent'
  text: string
  /** Epoch milliseconds. */
  createdAt: number
  /** Agent rows: how the turn ended. */
  status?: 'done' | 'partial' | 'failed'
  /** Metadata only (never image bytes). */
  attachment?: { source: AttachmentSource; label: string }
}

/** Appends one message unless the meeting already holds CHAT_STORED_MAX_MESSAGES. */
export function insertChatMessage(meetingId: number, row: ChatMessageRow): void {
  getDb()
    .prepare(
      `INSERT INTO meeting_chat_messages (meeting_id, turn_id, role, text, created_at, status, attachment)
       SELECT ?, ?, ?, ?, ?, ?, ?
       WHERE (SELECT COUNT(*) FROM meeting_chat_messages WHERE meeting_id = ?) < ?`,
    )
    .run(
      meetingId,
      row.turnId,
      row.role,
      row.text,
      row.createdAt,
      row.status ?? null,
      row.attachment ? JSON.stringify(row.attachment) : null,
      meetingId,
      CHAT_STORED_MAX_MESSAGES,
    )
}

export function listChatMessages(meetingId: number): ChatMessageRow[] {
  const rows = getDb()
    .prepare(
      `SELECT turn_id AS turnId, role, text, created_at AS createdAt, status, attachment
       FROM meeting_chat_messages WHERE meeting_id = ? ORDER BY created_at, id`,
    )
    .all(meetingId) as (Omit<ChatMessageRow, 'status' | 'attachment'> & {
    status: ChatMessageRow['status'] | null
    attachment: string | null
  })[]
  return rows.map(({ status, attachment, ...row }) => ({
    ...row,
    ...(status ? { status } : {}),
    ...(attachment ? { attachment: JSON.parse(attachment) } : {}),
  }))
}

/** Merge: the kept meeting takes the merged-away meeting's chat (its rows follow the meeting). */
export function reassignChatMessages(fromMeetingId: number, toMeetingId: number): void {
  getDb()
    .prepare('UPDATE meeting_chat_messages SET meeting_id = ? WHERE meeting_id = ?')
    .run(toMeetingId, fromMeetingId)
}
