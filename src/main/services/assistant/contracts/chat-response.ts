// One Agent Chat completion carries two results: the compact speakable suggestion first, then a
// reserved separator, then the conversational reply (chat-prompts.ts asks for exactly this).
// This splits that stream as it arrives so the suggestion card and the chat thread each get
// only their own text. The separator never reaches either view: while streaming, any trailing
// text that could still turn into the separator is held back until the next delta decides it.

export const REPLY_SEPARATOR = '<<<REPLY>>>'

/** 'complete': both parts arrived. 'missing-reply': no separator, or nothing after it.
 *  'missing-suggestion': nothing before the separator. 'empty': neither. */
export type ChatResponseStatus = 'complete' | 'missing-reply' | 'missing-suggestion' | 'empty'

export interface ChatResponse {
  suggestion: string
  reply: string
  status: ChatResponseStatus
}

/** Length of the longest suffix of `text` that is a proper prefix of the separator. */
function undecided(text: string): number {
  for (let n = Math.min(text.length, REPLY_SEPARATOR.length - 1); n > 0; n--)
    if (REPLY_SEPARATOR.startsWith(text.slice(-n))) return n
  return 0
}

/** The text that can safely be shown for each part. Before `final`, anything that could still
 *  become the separator is withheld. Repeated separators are dropped from the reply. */
export function splitChatResponse(
  raw: string,
  final: boolean,
): { suggestion: string; reply: string; separated: boolean } {
  const at = raw.indexOf(REPLY_SEPARATOR)
  if (at < 0)
    return {
      suggestion: final ? raw : raw.slice(0, raw.length - undecided(raw)),
      reply: '',
      separated: false,
    }
  let after = raw.slice(at + REPLY_SEPARATOR.length)
  if (!final) after = after.slice(0, after.length - undecided(after))
  return {
    suggestion: raw.slice(0, at),
    reply: after.split(REPLY_SEPARATOR).join('').replace(/^\s+/, ''),
    separated: true,
  }
}

function classify(suggestion: string, reply: string, separated: boolean): ChatResponseStatus {
  if (!suggestion) return reply ? 'missing-suggestion' : 'empty'
  return separated && reply ? 'complete' : 'missing-reply'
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
      response: { suggestion, reply: full, status: classify(suggestion, full, parts.separated) },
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
