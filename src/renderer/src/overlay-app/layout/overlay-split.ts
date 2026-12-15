export const DEFAULT_ANSWER_RATIO = 0.46
export const MIN_ANSWER_HEIGHT = 96
export const MIN_CHAT_HEIGHT = 120
export const DIVIDER_HEIGHT = 8
/** One keyboard step on the focused divider. */
export const DIVIDER_STEP = 16

export interface OverlaySplit {
  answerHeight: number
  chatHeight: number
  ratio: number
}

function finiteRatio(ratio: number): number {
  return Number.isFinite(ratio) ? ratio : DEFAULT_ANSWER_RATIO
}

/** Turns the durable answer share into pixel tracks, clamped for the current window. Below
 *  both minimums (the smallest window) the space is shared proportionally. */
export function overlaySplit(containerHeight: number, ratio: number): OverlaySplit {
  const available = Math.max(0, containerHeight - DIVIDER_HEIGHT)
  const minimumTotal = MIN_ANSWER_HEIGHT + MIN_CHAT_HEIGHT

  if (available < minimumTotal) {
    const answerHeight = Math.round(available * (MIN_ANSWER_HEIGHT / minimumTotal))
    return {
      answerHeight,
      chatHeight: available - answerHeight,
      ratio: answerHeight / Math.max(1, available),
    }
  }

  const requested = Math.round(available * finiteRatio(ratio))
  const answerHeight = Math.min(available - MIN_CHAT_HEIGHT, Math.max(MIN_ANSWER_HEIGHT, requested))
  return {
    answerHeight,
    chatHeight: available - answerHeight,
    ratio: answerHeight / available,
  }
}

/** Converts a dragged answer height back to the ratio persisted in Settings. */
export function answerRatioFromHeight(containerHeight: number, answerHeight: number): number {
  const available = Math.max(1, containerHeight - DIVIDER_HEIGHT)
  return overlaySplit(containerHeight, answerHeight / available).ratio
}
