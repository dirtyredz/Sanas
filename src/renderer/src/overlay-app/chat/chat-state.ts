import {
  CHAT_THREAD_MAX_TURNS,
  type ChatEvent,
  type ChatSnapshot,
} from '@shared/live-controls/chat'

export function applyChatEvent(state: ChatSnapshot, event: ChatEvent): ChatSnapshot {
  if (event.meetingId !== state.meetingId || event.seq <= state.seq || event.kind === 'reset')
    return state
  const next = { ...state, seq: event.seq }
  switch (event.kind) {
    case 'steering':
      if (event.steering.revision > state.steering.revision) next.steering = event.steering
      break
    case 'turn': {
      const i = state.turns.findIndex((t) => t.id === event.turn.id)
      next.turns =
        i < 0
          ? [...state.turns, event.turn].slice(-CHAT_THREAD_MAX_TURNS)
          : state.turns.map((turn, index) => (index === i ? event.turn : turn))
      break
    }
    case 'reply-delta':
      next.turns = state.turns.map((turn) =>
        turn.id === event.turnId && turn.status === 'streaming'
          ? { ...turn, reply: turn.reply + event.text }
          : turn,
      )
  }
  return next
}

export function subscribeChat(
  api: Pick<Window['sanas']['chat'], 'get' | 'onEvent'>,
  meetingId: number,
  update: (snapshot: ChatSnapshot | null, failed?: boolean) => void,
) {
  let generation = 0
  let snapshot: ChatSnapshot | null = null
  let queue: ChatEvent[] | null = []
  async function refresh() {
    const current = ++generation
    snapshot = null
    queue = []
    update(null)
    try {
      const base = await api.get(meetingId)
      if (current !== generation) return
      if (base.meetingId !== meetingId) throw new Error('Meeting changed')
      snapshot = queue.sort((a, b) => a.seq - b.seq).reduce(applyChatEvent, base)
      queue = []
      update(snapshot)
    } catch {
      if (current === generation) {
        queue = null
        update(null, true)
      }
    }
  }
  const unsubscribe = api.onEvent((event) => {
    if (event.kind === 'reset' || event.meetingId !== meetingId) void refresh()
    else if (!snapshot) queue?.push(event)
    else {
      snapshot = applyChatEvent(snapshot, event)
      update(snapshot)
    }
  })
  void refresh()
  return () => {
    generation++
    unsubscribe()
  }
}
