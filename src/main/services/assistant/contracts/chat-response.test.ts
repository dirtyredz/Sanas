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

  it('shows no suggestion text until the separator has arrived', () => {
    const parser = new ChatResponseParser()
    expect(parser.push('**Say it**\n<<<RE')).toEqual({ suggestion: '', reply: '' })
    expect(parser.push('PLY>>>\nwhy')).toEqual({ suggestion: '**Say it**\n', reply: 'why' })
  })

  it('keeps a quoted inline separator as plain reply text, never a suggestion', () => {
    const raw = `You could say ${REPLY_SEPARATOR} to split it, but I would not.`
    for (let a = 1; a < raw.length; a++) {
      const out = stream(raw, [a])
      expect(out.suggestion).toBe('')
      expect(out.reply).toBe(raw)
    }
    expect(new ChatResponseParser().finish(raw).response.status).toBe('missing-suggestion')
  })

  it('needs a newline after the separator before it is confirmed', () => {
    const parser = new ChatResponseParser()
    expect(parser.push(`**Say it**\n${REPLY_SEPARATOR}`)).toEqual({ suggestion: '', reply: '' })
    expect(parser.push('\r\nwhy')).toEqual({ suggestion: '**Say it**\n', reply: 'why' })
    expect(splitChatResponse(`x\n${REPLY_SEPARATOR}`, true).suggestion).toBe('x\n')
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

  it('treats output without the separator as reply only, never as a suggestion', () => {
    const parser = new ChatResponseParser()
    expect(parser.push('Sure, I can')).toEqual({ suggestion: '', reply: '' })
    const { response, replyRest } = parser.finish('Sure, I can help with that.')
    expect(response).toEqual({
      suggestion: '',
      reply: 'Sure, I can help with that.',
      status: 'missing-suggestion',
    })
    expect(replyRest).toBe('Sure, I can help with that.')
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

  it('splits at the first standalone separator line only', () => {
    const out = splitChatResponse(`a\n${REPLY_SEPARATOR}\nb ${REPLY_SEPARATOR} c`, true)
    expect(out).toEqual({ suggestion: 'a\n', reply: `b ${REPLY_SEPARATOR} c` })
  })

  it('lets the provider full text supersede the streamed deltas at the end', () => {
    const parser = new ChatResponseParser()
    parser.push('**Say')
    const { response, replyRest } = parser.finish(RAW)
    expect(response.status).toBe('complete')
    expect(replyRest).toBe('Because the topic shifted.')
  })
})
