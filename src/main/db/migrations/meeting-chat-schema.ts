/** v18: the meeting's Agent Chat, kept as text with the meeting (docs/DECISIONS.md 2026-12-15).
 *  Additive only: a new table and index, no existing row touched. One row per message (owner
 *  or agent); an agent row exists only once its turn settled. `attachment` is JSON metadata
 *  (source and label), never image bytes. Deleting the meeting cascades. */
export const meetingChatSchema = `
  CREATE TABLE IF NOT EXISTS meeting_chat_messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    turn_id    INTEGER NOT NULL,
    role       TEXT NOT NULL CHECK (role IN ('owner', 'agent')),
    text       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status     TEXT,
    attachment TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_meeting_chat_messages_meeting
    ON meeting_chat_messages(meeting_id, id);
`
