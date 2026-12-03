import { expect, it } from 'vitest'
import { liveMatch } from './live-match'

it('keeps each alternative a quoted phrase of plain words', () => {
  expect(liveMatch([['as9', 'a s nine'], ['writeback_change'], ['7,200']])).toBe(
    '"as9" OR "a s nine" OR "writeback change" OR "7 200"',
  )
})
it('never passes FTS grammar through and drops empty phrases', () => {
  expect(liveMatch([['" OR * ( :', 'NEAR(x y)']])).toBe('"or" OR "near x y"')
  expect(liveMatch([['" * :']])).toBeNull()
  expect(liveMatch([])).toBeNull()
})
it('bounds groups, alternatives and phrase length', () => {
  const groups = Array.from({ length: 12 }, (_, g) =>
    Array.from({ length: 9 }, (_, a) => `g${g}a${a} w2 w3 w4 w5 w6 w7 w8`),
  )
  const phrases = liveMatch(groups)!.split(' OR ')
  expect(phrases).toHaveLength(8 * 6)
  expect(phrases[0]).toBe('"g0a0 w2 w3 w4 w5 w6"')
})
