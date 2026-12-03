import { describe, expect, it } from 'vitest'
import {
  exchangeIdentifiers,
  pastMeetingVocabulary,
  sharesIdentifier,
  warmIdentifierPatterns,
} from './past-meeting-gate'
import { indexReferenceDoc } from './reference-gate'

// The past-meeting gate (docs/plans/past-meeting-gate-fix.md): a past passage reaches a prompt
// only when it shares an identifier the exchange names; shared vocabulary never opens it.

const DOC = [
  'ATLAS sends planner changes through the AS9 writeback service and Apigee.',
  'Each request carries a timestamp; drift over 7200 seconds is rejected.',
].join('\n')
const vocab = pastMeetingVocabulary(
  indexReferenceDoc(DOC, ['Acme']),
  ['Basic Auth', 'WPC', 'token'],
  ['Acme'],
)
const passes = (exchange: string, candidate: string): boolean =>
  sharesIdentifier(exchangeIdentifiers(vocab, exchange), candidate)

describe('pastMeetingVocabulary', () => {
  it('adds name-like glossary terms, never the platform or plain words', () => {
    const terms = vocab.identifiers.map((i) => i.term)
    expect(terms).toEqual(expect.arrayContaining(['AS9', '7200', 'Apigee', 'BasicAuth']))
    expect(terms).not.toContain('WPC')
    expect(terms).not.toContain('token')
  })
  it('counts the doc and glossary topic words by their plural-free key', () => {
    expect(vocab.topics.get('timestamp')).toBe(1)
    expect(vocab.topics.get('request')).toBe(1)
    expect(vocab.topics.get('token')).toBe(1)
    expect(vocab.topics.has('the')).toBe(false)
  })
})

describe('glossary person names', () => {
  const v = pastMeetingVocabulary(
    indexReferenceDoc(DOC, ['Acme']),
    ['Sam', 'Gregory', 'Priya Natarajan', 'Apigee', 'NxA', 'AS9'],
    ['Acme'],
  )
  const terms = v.identifiers.map((i) => i.term)
  it('drops a bare capitalised glossary word the reference doc never writes', () => {
    expect(terms).not.toContain('Sam')
    expect(terms).not.toContain('Gregory')
    expect(
      sharesIdentifier(exchangeIdentifiers(v, 'Sam, can you share your screen?'), 'Sam said hi'),
    ).toBe(false)
  })
  it('keeps a doc-written word, a shaped term and a multi-word term', () => {
    expect(terms).toEqual(expect.arrayContaining(['Apigee', 'NxA', 'AS9', 'PriyaNatarajan']))
  })
})

describe('sharesIdentifier', () => {
  it('passes a candidate that shares a spoken or written identifier with the exchange', () => {
    expect(passes('how does AS9 retry?', 'so the a s nine service retries twice')).toBe(true)
    expect(passes('the 7,200 second limit', 'drift past seventy two hundred seconds')).toBe(true)
    expect(passes('do we use basic auth there', 'Apigee checks Basic Auth first')).toBe(true)
  })
  it('fails on shared vocabulary, the platform or an unrelated identifier', () => {
    expect(
      passes('what about the request timestamp drift', 'timestamp drift on every request'),
    ).toBe(false)
    expect(passes('ATLAS and WPC today', 'ATLAS and WPC were slow')).toBe(false)
    expect(passes('how does AS9 retry?', 'Apigee retries after 7200 seconds')).toBe(false)
  })
  it('fails when the exchange only names the identifier inside a negation', () => {
    expect(passes('not about AS9 today', 'the AS9 service')).toBe(false)
  })
  it('admits identifiers the exchange names by shape alone', () => {
    expect(passes('what happened to ticket ABC-1234', 'ABC-1234 was closed')).toBe(true)
  })
})

describe('warmIdentifierPatterns', () => {
  it('runs every identifier pattern without changing what they match', async () => {
    await warmIdentifierPatterns(vocab, () => false)
    expect(passes('so does it go to AS9?', 'AS9 writeback')).toBe(true)
  })

  it('stops once the meeting is stale', async () => {
    const big = { ...vocab, identifiers: Array(20000).fill(vocab.identifiers[0]) }
    let stale = false
    const done = warmIdentifierPatterns(big, () => stale)
    stale = true
    await expect(done).resolves.toBeUndefined()
  })
})
