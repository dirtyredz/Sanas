import { describe, expect, it } from 'vitest'
import type { SuggestionEvent, SuggestionPurpose } from '@shared/types'
import {
  EMPTY_WHISPER_HISTORY,
  shouldFollowNewAmbient,
  whisperHistoryReducer,
} from './whisper-history'

function event(
  suggestionId: number,
  kind: SuggestionEvent['kind'],
  text = '',
  trigger: SuggestionEvent['trigger'] = 'ambient',
  purpose: SuggestionPurpose = 'answer',
): SuggestionEvent {
  return { suggestionId, meetingId: 7, trigger, purpose, kind, text }
}

describe('whisper history', () => {
  it('a context change removes only coaching and preserves streaming answers and their selection', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'start', '', 'hotkey'),
      followNewest: true,
      now: 1,
    })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(2, 'done', 'old coach', 'ambient', 'next-point'),
      followNewest: false,
      now: 2,
    })
    state = whisperHistoryReducer(state, { type: 'context-changed' })
    expect(state.items.map((item) => item.suggestionId)).toEqual([1])
    expect(state.items[0].streaming).toBe(true)
    expect(state.selectedId).toBe(1)
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(1, 'done', 'answer after navigation', 'hotkey'),
      followNewest: false,
      now: 3,
    })
    expect(state.items[0].text).toBe('answer after navigation')
  })
  it('appends and updates items by suggestion id', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'start'),
      followNewest: true,
      now: 10,
    })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(1, 'delta', 'Hello'),
      followNewest: false,
      now: 20,
    })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(2, 'start'),
      followNewest: false,
      now: 30,
    })

    expect(state.items).toHaveLength(2)
    expect(state.items[0]).toMatchObject({ suggestionId: 1, text: 'Hello', streaming: true })
    expect(state.selectedId).toBe(1)
  })

  it('resets for a new meeting and always selects a requested answer', () => {
    const old = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'done', 'old'),
      followNewest: true,
      now: 10,
    })
    const next = whisperHistoryReducer(old, {
      type: 'event',
      event: { ...event(2, 'start', '', 'hotkey'), meetingId: 8 },
      followNewest: false,
      now: 20,
    })
    expect(next.meetingId).toBe(8)
    expect(next.items.map((item) => item.suggestionId)).toEqual([2])
    expect(next.selectedId).toBe(2)
  })

  it('follows a new answer immediately while the latest answer is selected', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'done', 'answer'),
      followNewest: true,
      now: 100,
    })
    expect(shouldFollowNewAmbient(state, { scrolled: false })).toBe(true)

    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(2, 'start'),
      followNewest: shouldFollowNewAmbient(state, { scrolled: false }),
      now: 101,
    })
    expect(state.selectedId).toBe(2)
  })

  it('stays on an older answer until Latest or next-to-end resumes following', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'done', 'first'),
      followNewest: true,
      now: 100,
    })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(2, 'done', 'second'),
      followNewest: true,
      now: 101,
    })
    state = whisperHistoryReducer(state, { type: 'select', suggestionId: 1 })

    expect(shouldFollowNewAmbient(state, { scrolled: false })).toBe(false)
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(3, 'start'),
      followNewest: shouldFollowNewAmbient(state, { scrolled: false }),
      now: 102,
    })
    expect(state.selectedId).toBe(1)

    state = whisperHistoryReducer(state, { type: 'select', suggestionId: 3 })
    expect(shouldFollowNewAmbient(state, { scrolled: false })).toBe(true)
  })

  it('stays on the latest answer while it has been scrolled', () => {
    const state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'done', 'long answer'),
      followNewest: true,
      now: 100,
    })

    expect(shouldFollowNewAmbient(state, { scrolled: true })).toBe(false)
  })

  it('keeps the next-point purpose from start to done', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'start', '', 'ambient', 'next-point'),
      followNewest: true,
      now: 10,
    })
    expect(state.items[0]).toMatchObject({ purpose: 'next-point', streaming: true })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(1, 'done', 'Next, check the status.', 'ambient', 'next-point'),
      followNewest: false,
      now: 20,
    })
    expect(state.items[0]).toMatchObject({
      purpose: 'next-point',
      streaming: false,
      text: 'Next, check the status.',
    })
  })

  it('still focuses a requested answer when followNewest is false', () => {
    let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
      type: 'event',
      event: event(1, 'done', 'one'),
      followNewest: true,
      now: 10,
    })
    state = whisperHistoryReducer(state, {
      type: 'event',
      event: event(2, 'start', '', 'hotkey'),
      followNewest: false,
      now: 20,
    })
    expect(state.selectedId).toBe(2)
  })
})

it('preserves persisted sources and linked detail metadata across selection and context invalidation', () => {
  let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, {
    type: 'event',
    event: {
      ...event(1, 'done', 'source'),
      storedSuggestionId: 101,
      groundingContextId: 7,
      contextRevision: 0,
    },
    followNewest: true,
    now: 1,
  })
  state = whisperHistoryReducer(state, {
    type: 'event',
    event: {
      ...event(2, 'done', 'detail', 'hotkey'),
      storedSuggestionId: 102,
      sourceSuggestionId: 101,
      manualKind: 'detail',
      contextRevision: 0,
    },
    followNewest: false,
    now: 2,
  })
  expect(state.selectedId).toBe(2)
  expect(state.items[1]).toMatchObject({
    storedSuggestionId: 102,
    sourceSuggestionId: 101,
    manualKind: 'detail',
    contextRevision: 0,
  })
  state = whisperHistoryReducer(state, {
    type: 'select',
    suggestionId: state.items.find(
      (i) => i.storedSuggestionId === state.items[1].sourceSuggestionId,
    )!.suggestionId,
  })
  state = whisperHistoryReducer(state, { type: 'context-changed' })
  expect(state.selectedId).toBe(1)
  expect(state.items).toHaveLength(2)
})

it('selects an existing answer without appending and restores a missing card from main', () => {
  const card = {
    ...event(1, 'done', 'Remembered answer'),
    streaming: false,
    storedSuggestionId: 42,
  }
  let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, { type: 'meeting', meetingId: 7 })
  state = whisperHistoryReducer(state, { type: 'reuse', card, now: 1 })
  state = whisperHistoryReducer(state, {
    type: 'event',
    event: event(2, 'done', 'Newer'),
    now: 2,
    followNewest: true,
  })
  expect(state.selectedId).toBe(2)
  state = whisperHistoryReducer(state, { type: 'reuse', card, now: 3 })
  expect(state.items).toHaveLength(2)
  expect(state.selectedId).toBe(1)
  expect(state.items[0].storedSuggestionId).toBe(42)
  expect(
    whisperHistoryReducer(state, { type: 'reuse', card: { ...card, meetingId: 8 }, now: 4 }),
  ).toBe(state)
})

it('selects a requested chat card immediately and preserves reading on steered ambient arrivals', () => {
  const receive = (e: SuggestionEvent) => ({
    type: 'event' as const,
    event: e,
    followNewest: false,
    now: 1,
  })
  let state = whisperHistoryReducer(EMPTY_WHISPER_HISTORY, receive(event(1, 'done')))
  state = whisperHistoryReducer(
    state,
    receive({ ...event(2, 'start', '', 'hotkey'), chatTurnId: 8, steeringRevision: 4 }),
  )
  expect(state.selectedId).toBe(2)
  expect(state.items[1]).toMatchObject({ chatTurnId: 8, steeringRevision: 4 })
  state = whisperHistoryReducer(state, receive({ ...event(3, 'start'), steeringRevision: 4 }))
  expect(state.selectedId).toBe(2)
})
