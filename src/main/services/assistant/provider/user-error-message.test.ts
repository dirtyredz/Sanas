import Anthropic from '@anthropic-ai/sdk'
import { expect, it } from 'vitest'
import { TokenBudgetError } from '../contracts/completion-result'
import { tagProviderError } from './provider-error'
import { PROVIDER_ERROR_TEXT as TEXT, userErrorMessage } from './user-error-message'

const body = (type: string): object => ({ type: 'error', error: { type, message: 'secret body' } })
const http = (status: number, type: string): unknown =>
  Anthropic.APIError.generate(status, body(type), undefined, new Headers())
/** An SSE `error` event: the SDK has the body and its type, but no status. */
const midStream = (type: 'overloaded_error' | 'rate_limit_error'): unknown =>
  new Anthropic.APIError(undefined, body(type), undefined, new Headers(), type)

it.each([
  ['503', http(503, 'api_error'), TEXT.unavailable],
  ['500', http(500, 'api_error'), TEXT.unavailable],
  ['529 overloaded', http(529, 'overloaded_error'), TEXT.unavailable],
  ['mid-stream overloaded', midStream('overloaded_error'), TEXT.unavailable],
  ['429', http(429, 'rate_limit_error'), TEXT.rateLimit],
  ['mid-stream rate limit', midStream('rate_limit_error'), TEXT.rateLimit],
  ['401', http(401, 'authentication_error'), TEXT.auth],
  ['403', http(403, 'permission_error'), TEXT.auth],
  ['400', http(400, 'invalid_request_error'), TEXT.unknown],
  ['timeout', tagProviderError(new Error('secret body'), 'timeout'), TEXT.timeout],
  ['connection', tagProviderError(new Error('secret body'), 'connection'), TEXT.network],
  ['plain error', new Error('secret body'), TEXT.unknown],
  ['non-error', 'secret body', TEXT.unknown],
])('maps %s to fixed text', (_name, error, expected) => {
  expect(userErrorMessage(error)).toBe(expected)
})

it('keeps our own budget message', () => {
  const error = new TokenBudgetError()
  expect(userErrorMessage(error)).toBe(error.message)
})
