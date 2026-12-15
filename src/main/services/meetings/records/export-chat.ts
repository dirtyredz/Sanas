import type { ChatMessageRow } from '../../../db/repos/meeting/meeting-chat-messages'

/** The export's Agent Chat section: the owner's messages and the agent's replies in time
 *  order, text and attachment labels only. Empty when the meeting kept no chat. */
export function chatMarkdown(rows: ChatMessageRow[]): string[] {
  if (rows.length === 0) return []
  const lines = ['## Agent Chat', '']
  for (const row of rows) {
    const at = new Date(row.createdAt).toISOString()
    const who = row.role === 'owner' ? 'Owner' : 'Agent'
    const note = row.status && row.status !== 'done' ? ` _(${row.status})_` : ''
    const attached = row.attachment
      ? ` _(attached ${row.attachment.source}: ${row.attachment.label})_`
      : ''
    lines.push(`- \`${at}\` **${who}:**${note}${attached} ${row.text.replace(/\n/g, '\n  ')}`)
  }
  lines.push('')
  return lines
}
