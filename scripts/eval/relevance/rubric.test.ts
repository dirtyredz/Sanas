import { expect, it } from 'vitest'
import { scoreAnswer, summarize } from './rubric'

it('flags an AS9/writeback mention only when the frozen context did not raise it', () => {
  const answer =
    '**Sounds good.** Phase two plugs into the existing AS9 writeback path via oleLinkChar.'
  const unprompted = scoreAnswer(answer, 'S3: feedback agent first, then work standards')
  expect(unprompted.unprompted).toBe(true)
  expect(unprompted.terms).toEqual(['as9', 'writeback', 'olelinkchar'])
  expect(scoreAnswer(answer, 'S1: how does the a s nine sync work?').unprompted).toBe(false)
  expect(scoreAnswer('**Measure mapping precision.**', '').terms).toEqual([])
})

it('detects agree openings (bold and filler-marked) but not later agreement', () => {
  expect(scoreAnswer('**Agreed: as described it is deterministic.**', '').opener).toBe('**Agreed')
  expect(
    scoreAnswer('**⟨Fair point⟩, but pilot data needs a retention plan.**', '').agreeOpening,
  ).toBe(true)
  expect(
    scoreAnswer('**The pilot needs a retention plan; agreed it is deterministic.**', '')
      .agreeOpening,
  ).toBe(false)
})

it('keeps suppressed and failed rows out of the rate base', () => {
  const rows = [
    { score: scoreAnswer('**Agreed, and AS9 sync too.**', '') },
    { score: scoreAnswer('**Ask how mapping accuracy is measured.**', '') },
    { score: scoreAnswer('<none>', '') },
    { score: null },
  ]
  expect(summarize(rows)).toMatchObject({
    rows: 4,
    answered: 2,
    suppressed: 1,
    failed: 1,
    unprompted: 1,
    agree: 1,
    unpromptedPct: 50,
    agreePct: 50,
  })
})
