import { expect, it } from 'vitest'
import { textWords, usesForm } from './subject-match'

const uses = (text: string, ...forms: string[]): boolean =>
  usesForm(textWords(text), forms.map(textWords))

it('matches whole words, case-insensitively, with an inflected last word', () => {
  expect(uses('Two Tokens were refreshed', 'token')).toBe(true)
  expect(uses('it was refreshed twice', 'refresh')).toBe(true)
  expect(uses('refreshing it', 'refresh')).toBe(true)
  expect(uses('the caches flush', 'cache')).toBe(true)
  expect(uses('the author signed it', 'auth')).toBe(false)
  expect(uses('tokenizer', 'token')).toBe(false)
})
it('matches a multi-word form only as the same words in order', () => {
  expect(uses('the time stamps drift', 'time stamp')).toBe(true)
  expect(uses('stamp the time', 'time stamp')).toBe(false)
  expect(uses('the time is up', 'time stamp')).toBe(false)
  expect(uses('time, stamp', 'time stamp')).toBe(true)
})
it('matches any of the alternatives', () => {
  expect(uses('the timestamp drifts', 'time stamp', 'timestamp')).toBe(true)
  expect(uses('nothing here', 'time stamp', 'timestamp', '')).toBe(false)
})
