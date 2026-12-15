// One Agent Chat completion carries two results: the compact speakable suggestion first, then a
// reserved separator, then the conversational reply (chat-prompts.ts asks for exactly this).
// This splits that stream as it arrives so the suggestion card and the chat thread each get
// only their own text. The separator counts only as a complete standalone line (chat-prompts.ts
// asks for that); the token quoted inside a sentence is plain text. Only text before a confirmed
// separator line is ever a suggestion: it is published and stored, the reply stays in the
// overlay. Output without one is unclassified, so it is reply-only and never a suggestion.

export const REPLY_SEPARATOR = '<<<REPLY>>>'

/** 'complete': both parts arrived. 'missing-reply': nothing after the separator.
 *  'missing-suggestion': no separator, or nothing before it. 'empty': neither. */
export type ChatResponseStatus = 'complete' | 'missing-reply' | 'missing-suggestion' | 'empty'

export interface ChatResponse {
  suggestion: string
  reply: string
  status: ChatResponseStatus
}

/** The first separator that stands alone on its line: at the start of the text or right after a
 *  newline, then a newline (a \r before it is allowed). At the very end of a finished text the
 *  newline is not needed. Quoting the token inside a sentence never matches. */
function findSeparatorLine(raw: string, final: boolean): { at: number; end: number } | null {
  let from = 0
  for (;;) {
    const at = raw.indexOf(REPLY_SEPARATOR, from)
    if (at < 0) return null
    from = at + 1
    if (at > 0 && raw[at - 1] !== '\n') continue
    let end = at + REPLY_SEPARATOR.length
    if (raw[end] === '\r') end++
    if (raw[end] === '\n') return { at, end: end + 1 }
    if (final && end === raw.length) return { at, end }
  }
}

/** The text that can safely be shown for each part. Nothing is a suggestion until a complete
 *  separator line has arrived; a text without one is all reply (shown once final). */
export function splitChatResponse(
  raw: string,
  final: boolean,
): { suggestion: string; reply: string } {
  const sep = findSeparatorLine(raw, final)
  if (!sep) return { suggestion: '', reply: final ? raw.replace(/^\s+/, '') : '' }
  return { suggestion: raw.slice(0, sep.at), reply: raw.slice(sep.end).replace(/^\s+/, '') }
}

function classify(suggestion: string, reply: string): ChatResponseStatus {
  if (!suggestion) return reply ? 'missing-suggestion' : 'empty'
  return reply ? 'complete' : 'missing-reply'
}

/** Incremental splitter for one streamed completion. Every value it returns is new text only. */
export class ChatResponseParser {
  private raw = ''
  private suggestionShown = 0
  private replyShown = 0

  /** One provider delta in; the new suggestion and reply text it makes safe to show out. */
  push(delta: string): { suggestion: string; reply: string } {
    this.raw += delta
    return this.advance(splitChatResponse(this.raw, false))
  }

  /** The completion ended with `raw` (the provider's full text; it supersedes the deltas).
   *  Returns the validated parts and the reply text not yet handed out. */
  finish(raw: string = this.raw): { response: ChatResponse; replyRest: string } {
    if (raw.length >= this.raw.length) this.raw = raw
    const parts = splitChatResponse(this.raw, true)
    const { reply } = this.advance(parts)
    const suggestion = parts.suggestion.trim()
    const full = parts.reply.trim()
    return {
      response: { suggestion, reply: full, status: classify(suggestion, full) },
      replyRest: reply,
    }
  }

  private advance(parts: { suggestion: string; reply: string }): {
    suggestion: string
    reply: string
  } {
    const suggestion = parts.suggestion.slice(this.suggestionShown)
    const reply = parts.reply.slice(this.replyShown)
    this.suggestionShown = Math.max(this.suggestionShown, parts.suggestion.length)
    this.replyShown = Math.max(this.replyShown, parts.reply.length)
    return { suggestion, reply }
  }
}
