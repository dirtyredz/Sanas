import { useLayoutEffect, useRef } from 'react'
import type { ChatTurn } from '@shared/live-controls/chat'
import { IconAnswer, Glyph, IconScreen } from '../controls/overlay-icons'

const sourceGlyph = { file: 'image', clipboard: 'paste', window: 'window' } as const

export function ChatThread({ turns, error }: { turns: ChatTurn[]; error: string }) {
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const last = turns.at(-1)
  useLayoutEffect(() => {
    follow.current = true
  }, [last?.id, error])
  useLayoutEffect(() => {
    const node = log.current
    if (node && follow.current) node.scrollTop = node.scrollHeight
  }, [turns, error])
  return (
    <div
      className="chat-thread"
      role="log"
      aria-label="Chat thread"
      tabIndex={0}
      ref={log}
      onScroll={({ currentTarget: node }) => {
        follow.current = node.scrollHeight - node.clientHeight - node.scrollTop < 8
      }}
    >
      {!turns.length && !error && (
        <p className="ov-empty">Ask a question or steer the next suggestion.</p>
      )}
      {turns.map((turn) => (
        <div key={turn.id} className="chat-turn">
          <div className="chat-owner">
            {turn.attachment && (
              <div className="sent-attachment" aria-label={turn.attachment.source}>
                {turn.attachment.source === 'screen' ? (
                  <IconScreen />
                ) : (
                  <Glyph name={sourceGlyph[turn.attachment.source]} />
                )}
                <span>{turn.attachment.label}</span>
              </div>
            )}
            {turn.ownerText}
          </div>
          <div className="chat-reply">
            <IconAnswer />
            <div>
              {turn.reply}
              {turn.status === 'streaming' && (
                <span className="updating">{turn.reply ? ' ▍' : 'Thinking…'}</span>
              )}
              {(turn.status === 'failed' || turn.status === 'partial') && (
                <div className="ov-message--error">
                  {turn.notice ||
                    (turn.status === 'failed'
                      ? 'Reply failed. Try again.'
                      : 'Incomplete response.')}
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
      {error && (
        <div className="ov-message ov-message--error" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}
