import type Anthropic from '@anthropic-ai/sdk'
import type { EmptyAnswerEvidence } from '../contracts/completion-result'
import { usageFromAnthropic } from './claude-usage'

// Evidence for "the model stopped with no visible text" (stop_reason max_tokens): counts and
// shapes only, never prompt, transcript or answer text. Field names avoid the word "token"
// because the main log redacts any key containing it (lifecycle/main-log.ts).

export function emptyAnswerEvidence(
  final: Pick<Anthropic.Message, 'stop_reason' | 'usage' | 'content' | 'model'>,
  req: { model: string; maxTokens: number; effort?: string },
  retry: boolean,
): EmptyAnswerEvidence {
  const raw = (final.usage ?? {}) as unknown as Record<string, unknown>
  const blocks: Record<string, number> = {}
  let thinkingChars = 0
  for (const b of final.content ?? []) {
    blocks[b.type] = (blocks[b.type] ?? 0) + 1
    if (b.type === 'thinking') thinkingChars += b.thinking?.length ?? 0
  }
  const usage = usageFromAnthropic(final.usage, false)
  const reportedThinking = raw.thinking_tokens
  return {
    stopReason: final.stop_reason,
    model: req.model,
    maxOutput: req.maxTokens,
    effort: req.effort ?? 'omitted',
    retry,
    inputCount: usage?.inputCount,
    outputCount: usage?.outputCount,
    ...(typeof reportedThinking === 'number' ? { thinkingCount: reportedThinking } : {}),
    blocks,
    thinkingChars,
  }
}
