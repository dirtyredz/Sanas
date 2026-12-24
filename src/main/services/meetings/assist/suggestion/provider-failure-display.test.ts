import { expect, it, vi } from 'vitest'
import type { ChatEvent } from '@shared/live-controls/chat'
import type { SuggestionEvent } from '@shared/types'
import { sendChat } from '../chat/chat-requests'
import { MeetingChat } from '../chat/meeting-chat'
import { SuggestionRunner, type SuggestionRequest } from './suggestion-runner'

// What each overlay pane receives when the provider answers 503 (dk-2a9e3f26). The error
// is shaped like the SDK's: status on the object, "<status> <response body>" as message.
const BODY = '{"type":"error","error":{"type":"api_error","message":"upstream connect error"}}'
const unavailable = (): Error => Object.assign(new Error(`503 ${BODY}`), { status: 503 })
const READABLE = 'The AI service is busy or unavailable — try again shortly.'

const request: SuggestionRequest = {
  meetingId: 7,
  trigger: 'hotkey',
  purpose: 'answer',
  atMs: 0,
  apiKey: 'sk',
  model: 'claude-sonnet-5-5',
  system: 'sys',
  userContent: 'window',
  maxTokens: 500,
  effort: 'low',
  timeoutMs: 25_000,
  delivery: 'stream',
}

function harness() {
  const events: SuggestionEvent[] = []
  const log = vi.fn()
  const runner = new SuggestionRunner({
    provider: { complete: () => Promise.reject(unavailable()) },
    emit: (e) => events.push(e),
    persist: () => undefined,
    hold: () => undefined,
    release: () => undefined,
    log,
  })
  return { runner, events, log }
}

it('suggestions pane: a 503 is a short message; the body goes to the log only', async () => {
  const t = harness()
  await t.runner.start(request)!.done
  expect(t.events.at(-1)).toMatchObject({ kind: 'error', text: READABLE })
  expect(JSON.stringify(t.events)).not.toContain('upstream connect error')
  expect(t.log).toHaveBeenCalledWith(expect.stringContaining(`503 ${BODY}`))
})

it('chat pane: a 503 fails the turn with the same short message', async () => {
  const t = harness()
  const chat = new MeetingChat({ now: () => 0, setTimer: () => 0, clearTimer: () => {} }, () => {})
  const chatEvents: ChatEvent[] = []
  chat.subscribe((e) => chatEvents.push(e))
  chat.begin(7)
  let done: Promise<unknown> | undefined
  sendChat(
    {
      chat,
      now: () => 0,
      admit: (_input, run) => {
        done = t.runner.start({ ...request, split: run.split }, run.lifecycle)!.done
        return { accepted: true }
      },
    },
    7,
    'what should I say?',
  )
  await done
  expect(chat.snapshot(7).turns[0]).toMatchObject({ status: 'failed', notice: READABLE })
  expect(JSON.stringify(chatEvents)).not.toContain('upstream connect error')
})
