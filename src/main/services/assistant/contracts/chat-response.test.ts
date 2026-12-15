import { describe, expect, it } from 'vitest'
import { ChatResponseParser, REPLY_SEPARATOR, splitChatResponse } from './chat-response'

const RAW = `**Say this now**\nOne line.\n${REPLY_SEPARATOR}\nBecause the topic shifted.`

function stream(raw: string, cuts: number[]): { suggestion: string; reply: string; rest: string } {
  const parser = new ChatResponseParser()
  let suggestion = ''
  let reply = ''
  let from = 0
  for (const at of [...cuts, raw.length]) {
    const out = parser.push(raw.slice(from, at))
    suggestion += out.suggestion
    reply += out.reply
    from = at
  }
  const { replyRest } = parser.finish(raw)
  return { suggestion, reply: reply + replyRest, rest: replyRest }
}

describe('ChatResponseParser', () => {
  it('splits at every possible delta boundary without leaking the separator', () => {
    for (let a = 1; a < RAW.length; a++) {
      const out = stream(RAW, [a])
      expect(out.suggestion).not.toContain('<<<')
      expect(out.reply).not.toContain('<<<')
      expect(out.suggestion.trim()).toBe('**Say this now**\nOne line.')
      expect(out.reply).toBe('Because the topic shifted.')
    }
  })

  it('handles a separator split one character per delta', () => {
    const cuts = Array.from({ length: RAW.length - 1 }, (_, i) => i + 1)
    const out = stream(RAW, cuts)
    expect(out.suggestion.trim()).toBe('**Say this now**\nOne line.')
    expect(out.reply).toBe('Because the topic shifted.')
  })

  it('releases held text that turned out not to be the separator', () => {
    const parser = new ChatResponseParser()
    expect(parser.push('a <<<RE').suggestion).toBe('a ')
    expect(parser.push('D').suggestion).toBe('<<<RED')
  })

  it('reports a complete response', () => {
    const parser = new ChatResponseParser()
    parser.push(RAW)
    expect(parser.finish().response).toEqual({
      suggestion: '**Say this now**\nOne line.',
      reply: 'Because the topic shifted.',
      status: 'complete',
    })
  })

  it('flags a missing separator as a missing reply and never fabricates one', () => {
    const parser = new ChatResponseParser()
    parser.push('**Only a suggestion**')
    expect(parser.finish().response).toEqual({
      suggestion: '**Only a suggestion**',
      reply: '',
      status: 'missing-reply',
    })
  })

  it('flags an empty suggestion, an empty reply and an empty response', () => {
    const missingSuggestion = new ChatResponseParser()
    missingSuggestion.push(`${REPLY_SEPARATOR}\nJust talk.`)
    expect(missingSuggestion.finish().response.status).toBe('missing-suggestion')
    const missingReply = new ChatResponseParser()
    missingReply.push(`**Say it**\n${REPLY_SEPARATOR}\n  `)
    expect(missingReply.finish().response.status).toBe('missing-reply')
    const empty = new ChatResponseParser()
    expect(empty.finish('').response.status).toBe('empty')
  })

  it('drops repeated separators from the reply', () => {
    expect(splitChatResponse(`a${REPLY_SEPARATOR}b${REPLY_SEPARATOR}c`, true).reply).toBe('bc')
  })

  it('lets the provider full text supersede the streamed deltas at the end', () => {
    const parser = new ChatResponseParser()
    parser.push('**Say')
    const { response, replyRest } = parser.finish(RAW)
    expect(response.status).toBe('complete')
    expect(replyRest).toBe('Because the topic shifted.')
  })
})
