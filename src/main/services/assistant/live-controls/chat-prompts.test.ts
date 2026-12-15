import { expect, it } from 'vitest'
import { REPLY_SEPARATOR } from '../contracts/chat-response'
import { chatTail, recentExchanges } from './chat-prompts'

const ex = (n: number, size = 10): { ownerText: string; reply: string } => ({
  ownerText: `q${n}`.padEnd(size / 2, '.'),
  reply: `a${n}`.padEnd(size / 2, '.'),
})

it('keeps at most the four newest exchanges, oldest first', () => {
  const all = [1, 2, 3, 4, 5, 6].map((n) => ex(n))
  expect(recentExchanges(all).map((e) => e.ownerText.slice(0, 2))).toEqual(['q3', 'q4', 'q5', 'q6'])
})

it('stops at the first exchange that would pass 3,000 characters together', () => {
  const all = [ex(1, 100), ex(2, 2000), ex(3, 1000), ex(4, 1500)]
  expect(recentExchanges(all).map((e) => e.ownerText.slice(0, 2))).toEqual(['q3', 'q4'])
})

it('the tail carries the message in full and the two-part contract after it', () => {
  const message = 'm'.repeat(4000)
  const tail = chatTail(message, [ex(1)])
  expect(tail).toContain(message)
  expect(tail.indexOf('<earlier-chat>')).toBeLessThan(tail.indexOf(message))
  expect(tail.indexOf(message)).toBeLessThan(tail.indexOf(REPLY_SEPARATOR))
  expect(chatTail('hi', [])).not.toContain('<earlier-chat>')
})
