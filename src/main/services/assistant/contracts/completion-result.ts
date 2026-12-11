export interface CompletionResult {
  stopReason: string | null
  text: string
}

/** Counts and shapes of a response that ended with no visible text. No text of any kind. */
export interface EmptyAnswerEvidence {
  stopReason: string | null
  model: string
  maxOutput: number
  effort: string
  /** True for the enlarged-budget second attempt. */
  retry: boolean
  inputCount?: number
  outputCount?: number
  /** Only when the API reports thinking usage separately. */
  thinkingCount?: number
  /** Content block type to how many. */
  blocks: Record<string, number>
  thinkingChars: number
}

export class TokenBudgetError extends Error {
  constructor(readonly evidence?: EmptyAnswerEvidence) {
    super('Answer budget used up — raise the max token budget for this answer.')
    this.name = 'TokenBudgetError'
  }
}

/** Refuse to turn an exhausted, empty response into a blank whisper. */
export function completionText(result: CompletionResult, evidence?: EmptyAnswerEvidence): string {
  if (!result.text && result.stopReason === 'max_tokens') {
    throw new TokenBudgetError(evidence)
  }
  return result.text
}
