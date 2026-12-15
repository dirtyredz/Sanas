import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SuggestionEvent } from '@shared/types'
import type { AssistRequest } from '../../../assistant/types'
import { ChatResponseParser } from '../../../assistant/contracts/chat-response'
import { observeLatency } from '../latency/latency'
import { providerUserContent } from './run-input'
import {
  SuggestionRunner,
  type StoredSuggestion,
  type SuggestionRequest,
  type SuggestionSplit,
} from './suggestion-runner'

const SECRET = 'PRIVATE-STEERING-be-brief'
const MESSAGE = 'PRIVATE-CHAT-what about pricing?'

function harness() {
  const sent: AssistRequest[] = []
  const finish: ((text: string) => void)[] = []
  const events: SuggestionEvent[] = []
  const stored: StoredSuggestion[] = []
  const logs: string[] = []
  const runner = new SuggestionRunner({
    provider: {
      complete: (req) =>
        new Promise<string>((resolve) => {
          sent.push(req)
          finish.push(resolve)
        }),
    },
    emit: (e) => events.push(e),
    persist: (s) => {
      stored.push(s)
      return 41
    },
    hold: () => undefined,
    release: () => undefined,
    log: (m) => logs.push(m),
  })
  return { runner, sent, finish, events, stored, logs }
}

const request = (over: Partial<SuggestionRequest> = {}): SuggestionRequest => ({
  meetingId: 7,
  trigger: 'hotkey',
  purpose: 'answer',
  atMs: 1_000,
  apiKey: 'sk',
  model: 'm',
  system: 'sys',
  userContent: 'window',
  requestText: 'typed ask',
  maxTokens: 500,
  effort: 'low',
  timeoutMs: 25_000,
  delivery: 'stream',
  ...over,
})

/** The suggestion half of a chat completion, as slice (b) wires it. */
function chatSplit(replies: string[]): SuggestionSplit {
  const parser = new ChatResponseParser()
  return {
    push: (delta) => {
      const parts = parser.push(delta)
      if (parts.reply) replies.push(parts.reply)
      return parts.suggestion
    },
    finish: (raw) => {
      const { response, replyRest } = parser.finish(raw)
      if (replyRest) replies.push(replyRest)
      return response.suggestion
    },
  }
}

describe('run input', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('without private input the provider receives exactly userContent', () => {
    expect(providerUserContent({ userContent: 'window' })).toBe('window')
    expect(providerUserContent({ userContent: 'window', privateInput: {} })).toBe('window')
  })

  it('private input reaches the provider but never the stored row, events or logs', async () => {
    const records: string[] = []
    const evidence = observeLatency((r) => records.push(JSON.stringify(r)))
    try {
      const t = harness()
      const run = t.runner.start(
        request({ privateInput: { lead: SECRET, tail: MESSAGE }, steeringRevision: 3 }),
      )!
      expect(t.sent[0].userContent).toBe(`${SECRET}\n\nwindow\n\n${MESSAGE}`)
      t.sent[0].onDelta?.('Say the number.')
      t.finish[0]('Say the number.')
      await expect(run.done).resolves.toBe('done')
      expect(t.stored).toHaveLength(1)
      expect(t.stored[0].promptWindow).toBe('window')
      expect(t.stored[0].requestText).toBe('typed ask')
      const leaked = JSON.stringify([t.stored, t.events, t.logs, records])
      expect(leaked).not.toContain('PRIVATE')
    } finally {
      evidence.stop()
    }
  })

  it('tags ride events only and are never stored', async () => {
    const t = harness()
    const run = t.runner.start(request({ steeringRevision: 3, chatTurnId: 9 }))!
    t.finish[0]('Answer.')
    await run.done
    expect(t.events.map((e) => [e.kind, e.steeringRevision, e.chatTurnId])).toEqual([
      ['start', 3, 9],
      ['done', 3, 9],
    ])
    expect(t.stored[0]).not.toHaveProperty('steeringRevision')
    expect(t.stored[0]).not.toHaveProperty('chatTurnId')
  })

  it('a split stream publishes and stores only the suggestion part', async () => {
    const t = harness()
    const replies: string[] = []
    const run = t.runner.start(request({ split: chatSplit(replies) }))!
    for (const delta of [
      'Lead with ',
      'the ROI.\n<<<RE',
      'PLY>>>\nBecause they ',
      'asked about cost.',
    ])
      t.sent[0].onDelta?.(delta)
    t.finish[0]('Lead with the ROI.\n<<<REPLY>>>\nBecause they asked about cost.')
    await expect(run.done).resolves.toBe('done')
    const shown = t.events
      .filter((e) => e.kind === 'delta')
      .map((e) => e.text)
      .join('')
    expect(shown).toBe('Lead with the ROI.\n')
    expect(t.events.at(-1)).toMatchObject({ kind: 'done', text: 'Lead with the ROI.' })
    expect(t.stored[0].text).toBe('Lead with the ROI.')
    expect(JSON.stringify([t.events, t.stored])).not.toContain('REPLY')
    expect(JSON.stringify([t.events, t.stored])).not.toContain('asked about cost')
    expect(replies.join('')).toBe('Because they asked about cost.')
  })
})
