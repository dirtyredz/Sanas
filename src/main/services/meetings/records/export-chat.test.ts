import { expect, it } from 'vitest'
import { chatMarkdown } from './export-chat'

it('renders nothing without chat', () => {
  expect(chatMarkdown([])).toEqual([])
})

it('renders owner and agent messages with status and attachment labels, text only', () => {
  const md = chatMarkdown([
    {
      turnId: 1,
      role: 'owner',
      text: 'ask about budget',
      createdAt: Date.UTC(2026, 11, 15, 15, 0, 0),
      attachment: { source: 'window', label: 'Build log' },
    },
    { turnId: 1, role: 'agent', text: 'line one\nline two', createdAt: 2000, status: 'partial' },
  ]).join('\n')
  expect(md).toContain('## Agent Chat')
  expect(md).toContain('**Owner:** _(attached window: Build log)_ ask about budget')
  expect(md).toContain('**Agent:** _(partial)_ line one\n  line two')
})
