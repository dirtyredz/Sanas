import { useEffect, useRef, useState } from 'react'
import { CHAT_PINS_MAX_CHARS, type ChatSnapshot } from '@shared/live-controls/chat'
import { subscribeChat } from './chat-state'

export type MeetingChatModel = ReturnType<typeof useMeetingChat>

export function useMeetingChat(meetingId: number | null) {
  const [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    const reset = () => {
      generation.current++
      setPending(false)
      setError('')
    }
    reset()
    setFailed(false)
    setSnapshot(null)
    if (meetingId === null) return
    return subscribeChat(window.sanas.chat, meetingId, (value, failure = false) => {
      if (!value) reset()
      setSnapshot(value)
      setFailed(failure)
    })
  }, [meetingId, attempt])

  const current = snapshot?.meetingId === meetingId ? snapshot : null
  async function change(request: (id: number) => Promise<unknown>) {
    if (!current || pending) return false
    const token = generation.current
    setPending(true)
    setError('')
    try {
      await request(current.meetingId)
      return token === generation.current
    } catch {
      if (token === generation.current)
        setError('Could not update context. Check the meeting and try again.')
      return false
    } finally {
      if (token === generation.current) setPending(false)
    }
  }
  const remaining =
    CHAT_PINS_MAX_CHARS - (current?.steering.pins.reduce((n, p) => n + p.text.length, 0) ?? 0)
  function add(text: string) {
    if (text.trim().length > remaining) {
      setError('Pin limit reached. Shorten the text or remove a pin.')
      return Promise.resolve(false)
    }
    return change((id) => window.sanas.chat.addPin({ meetingId: id, text }))
  }
  return {
    snapshot: current,
    failed,
    retry: () => setAttempt((n) => n + 1),
    pending,
    error,
    add,
    remaining,
    clear: () => change((id) => window.sanas.chat.clearSteering(id)),
    remove: (pinId: number) =>
      change((id) => window.sanas.chat.removePin({ meetingId: id, pinId })),
  }
}
