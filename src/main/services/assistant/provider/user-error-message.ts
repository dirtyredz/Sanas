import { TokenBudgetError } from '../contracts/completion-result'
import { providerFailureCategory } from './provider-error'

// What the owner reads when a provider call fails. An SDK error's message is the HTTP status
// plus the raw response body, so it is never passed on: each class maps to fixed text, and
// the caller logs the original.

export const PROVIDER_ERROR_TEXT = {
  unavailable: 'The AI service is busy or unavailable — try again shortly.',
  rateLimit: 'Rate limit reached — wait a moment, then try again.',
  auth: 'The API key was rejected — check it in Settings.',
  timeout: 'The request timed out — try again.',
  network: 'Could not reach the AI service — check your connection and try again.',
  unknown: 'Could not get an answer — try again.',
} as const

export function userErrorMessage(error: unknown): string {
  if (error instanceof TokenBudgetError) return error.message // our own wording
  const category = providerFailureCategory(error)
  if (category === 'timeout') return PROVIDER_ERROR_TEXT.timeout
  if (category === 'connection') return PROVIDER_ERROR_TEXT.network
  const value = (error && typeof error === 'object' ? error : {}) as Record<string, unknown>
  // an error sent mid-stream has no HTTP status, only the API's error type
  const { status, type } = value
  if (status === 401 || status === 403 || type === 'authentication_error')
    return PROVIDER_ERROR_TEXT.auth
  if (status === 429 || type === 'rate_limit_error') return PROVIDER_ERROR_TEXT.rateLimit
  if (
    (typeof status === 'number' && status >= 500) ||
    type === 'overloaded_error' ||
    type === 'api_error'
  )
    return PROVIDER_ERROR_TEXT.unavailable
  return PROVIDER_ERROR_TEXT.unknown
}
