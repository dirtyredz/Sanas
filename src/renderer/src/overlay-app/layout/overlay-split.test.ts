import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ANSWER_RATIO,
  DIVIDER_HEIGHT,
  MIN_ANSWER_HEIGHT,
  MIN_CHAT_HEIGHT,
  answerRatioFromHeight,
  overlaySplit,
} from './overlay-split'

describe('overlay split', () => {
  it('gives the default window a 46% for suggestions', () => {
    const split = overlaySplit(418, DEFAULT_ANSWER_RATIO)
    expect(split.answerHeight).toBe(189)
  })

  it('keeps the requested answer share as the window grows', () => {
    const initial = overlaySplit(420, 0.4)
    const grown = overlaySplit(720, initial.ratio)
    expect(initial.answerHeight + initial.chatHeight + DIVIDER_HEIGHT).toBe(420)
    expect(grown.answerHeight + grown.chatHeight + DIVIDER_HEIGHT).toBe(720)
    expect(grown.ratio).toBeCloseTo(initial.ratio, 2)
  })

  it('clamps both panes to their minimum heights', () => {
    expect(overlaySplit(500, 0).answerHeight).toBe(MIN_ANSWER_HEIGHT)
    expect(overlaySplit(500, 1).chatHeight).toBe(MIN_CHAT_HEIGHT)
    expect(overlaySplit(500, Number.NaN).ratio).toBeCloseTo(DEFAULT_ANSWER_RATIO, 1)
  })

  it('shares a minimum-size window proportionally, keeping a compact preview', () => {
    const tiny = overlaySplit(180, 0.9)
    expect(tiny.answerHeight + tiny.chatHeight + DIVIDER_HEIGHT).toBe(180)
    expect(tiny.answerHeight).toBeGreaterThan(70)
  })

  it('clamps dragged pixels and returns the effective ratio', () => {
    expect(answerRatioFromHeight(500, 10)).toBeCloseTo(MIN_ANSWER_HEIGHT / (500 - DIVIDER_HEIGHT))
    expect(answerRatioFromHeight(500, 490)).toBeCloseTo(
      (500 - DIVIDER_HEIGHT - MIN_CHAT_HEIGHT) / (500 - DIVIDER_HEIGHT),
    )
  })
})
