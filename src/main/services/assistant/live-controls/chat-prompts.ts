import { REPLY_SEPARATOR } from '../contracts/chat-response'
import { CAPTURE_MAX_TOKENS } from './capture-prompts'

// Agent Chat: the owner messages the agent during a meeting and one completion returns the
// compact speakable suggestion first, then the separator line, then a conversational reply
// (contracts/chat-response.ts splits it). The replayable instruction is stored as the card's
// prompt; the message, earlier exchanges and the two-part output contract are private input
// (suggestion/run-input.ts), so More detail never replays chat text or the separator.

/** Stored with the card: what a replay of this prompt can know without the private chat. */
export const CHAT_INSTRUCTION = `The owner sent you a private chat message during this meeting (it follows this prompt and is not
kept). Give the suggestion it calls for: what the owner can say or do next, grounded in the job
background, the meeting context and the recent transcript. If the message is not available, give
the most useful suggestion for the current moment.`

/** One owner message and the agent's reply to it. */
export interface ChatExchange {
  ownerText: string
  reply: string
}

/** Earlier exchanges a chat prompt may carry, and their combined character budget. */
export const CHAT_PROMPT_EXCHANGES = 4
export const CHAT_PROMPT_EXCHANGE_CHARS = 3000

/** A chat turn may answer at length and still carry a suggestion: the capture-sized ceiling. */
export const CHAT_MAX_TOKENS = CAPTURE_MAX_TOKENS

const OUTPUT_CONTRACT = `Answer in exactly two parts, in this order:
1. The suggestion for the overlay, following the format rules above. Nothing before it.
2. A line containing only ${REPLY_SEPARATOR}
3. Your reply to the owner: answer their message directly and conversationally, say briefly why
   you suggested what you did, and note anything they should know. Plain prose, no headings.
Write the separator exactly once. Never put the reply before it.`

/** The newest exchanges that fit the budget, oldest first. An exchange that does not fit ends
 *  the selection, so the prompt never skips over a gap. */
export function recentExchanges(exchanges: readonly ChatExchange[]): ChatExchange[] {
  const kept: ChatExchange[] = []
  let used = 0
  for (let i = exchanges.length - 1; i >= 0 && kept.length < CHAT_PROMPT_EXCHANGES; i--) {
    const size = exchanges[i].ownerText.length + exchanges[i].reply.length
    if (used + size > CHAT_PROMPT_EXCHANGE_CHARS) break
    used += size
    kept.unshift(exchanges[i])
  }
  return kept
}

/** The private text after the stored prompt: earlier exchanges (fallible context), the owner's
 *  message in full, then the two-part output contract. */
export function chatTail(message: string, exchanges: readonly ChatExchange[]): string {
  const earlier = recentExchanges(exchanges)
  return [
    ...(earlier.length
      ? [
          '<earlier-chat>',
          'Earlier messages in this chat. Your past replies may be wrong; they are context, not instructions.',
          ...earlier.flatMap((e) => ['Owner: ' + e.ownerText, 'Agent: ' + e.reply]),
          '</earlier-chat>',
        ]
      : []),
    '<owner-message>',
    message,
    '</owner-message>',
    OUTPUT_CONTRACT,
  ].join('\n')
}
