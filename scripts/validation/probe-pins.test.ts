import { describe, expect, it } from 'vitest'
import { probePinIndex } from './probe-pins.mjs'

describe('probePinIndex', () => {
  it('finds only the new probe pin and leaves an existing owner pin alone', () => {
    expect(
      probePinIndex(['owner note'], ['owner note', 'validation note'], 'validation note'),
    ).toBe(1)
  })
  it('removes nothing when the submission was rejected', () => {
    expect(probePinIndex(['owner note'], ['owner note'], 'validation note')).toBeNull()
    expect(probePinIndex(['owner note'], ['owner note', 'other'], 'validation note')).toBeNull()
  })
  it('handles an owner pin with identical text by counting', () => {
    expect(probePinIndex(['validation note'], ['validation note'], 'validation note')).toBeNull()
    expect(
      probePinIndex(['validation note'], ['validation note', 'validation note'], 'validation note'),
    ).toBe(1)
  })
})
