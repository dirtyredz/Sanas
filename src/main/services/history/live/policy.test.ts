import { describe, expect, it } from 'vitest'
import { pastMeetingVocabulary } from '../../assistant/relevance/past-meeting-gate'
import { indexReferenceDoc } from '../../assistant/relevance/reference-gate'
import { liveRetrieval, warmSubject } from './policy'

const DOC = [
  'The AS9 writeback service sends a bearer token; authentication uses Basic Auth credentials.',
  'Each request carries a timestamp; timestamp drift over 7200 seconds rejects the request.',
  'Authentication failures return 401. The caller retries with fresh credentials via the API.',
  'Boomi and Apigee route every call to Acme.',
].join('\n')
const vocab = pastMeetingVocabulary(
  indexReferenceDoc(DOC, ['Acme']),
  ['Apigee', 'timestamp'],
  ['Acme'],
)
const ids = (own: string, exchange = own): string[] | undefined =>
  liveRetrieval(vocab, own, exchange)?.search.map((g) => g[0])
const subject = (own: string, exchange = own): string[] | undefined =>
  liveRetrieval(vocab, own, exchange)?.subject.map((t) => t.forms[0])

describe('liveRetrieval', () => {
  it.each([
    'hello',
    'how are you doing today',
    'can you tell me more about the timestamp drift',
    'I agree, let us dive into the caches',
  ])('asks nothing when the exchange names no identifier: %s', (text) =>
    expect(liveRetrieval(vocab, text, text)).toBeNull(),
  )
  it('searches at most two identifiers, those the request names first', () => {
    const exchange = 'what about Apigee and AS9 here\nBoomi said 7200 earlier'
    expect(ids('what about Apigee and AS9 here', exchange)!.sort()).toEqual(['apigee', 'as9'])
    expect(ids('what about Apigee', 'what about Apigee\nearlier we said 7200')).toEqual([
      'apigee',
      '7200',
    ])
    // the gate still knows every identifier the exchange names
    expect(liveRetrieval(vocab, exchange, exchange)!.identifiers).toHaveLength(4)
  })
  it('takes subject words from the doc, most often said first; filler never enters', () => {
    const own = 'I agree, so dive into how AS9 handles the bearer token, the token auth and caches'
    const s = subject(own)!
    expect(s[0]).toBe('token')
    expect(s).toEqual(expect.arrayContaining(['bearer', 'auth']))
    for (const filler of ['agree', 'dive', 'caches', 'cache']) expect(s).not.toContain(filler)
  })
  it('leaves generic and platform words out of the subject', () => {
    expect(subject('does AS9 call the API through Acme for every request')).toEqual(['request'])
  })
  it('carries spoken forms and prefix families as alternatives of one term', () => {
    const r = liveRetrieval(vocab, 'the a s nine auth part', 'the a s nine auth part')!
    expect(r.search[0]).toEqual(expect.arrayContaining(['as9', 'as nine', 'a s nine']))
    expect(r.subject.find((t) => t.forms[0] === 'auth')!.forms).toEqual(
      expect.arrayContaining(['auth', 'authentication']),
    )
  })
  it('joins split compounds and counts how often each subject word is said', () => {
    const own = 'AS9 time stamps, the timestamp and credentials'
    expect(liveRetrieval(vocab, own, own)!.subject).toEqual([
      expect.objectContaining({ forms: expect.arrayContaining(['time stamp']), said: 2 }),
      expect.objectContaining({ forms: ['credential'], said: 1 }),
    ])
  })
  it('opens on an identifier the exchange names by shape alone, never on a negated one', () => {
    expect(
      liveRetrieval(vocab, 'what is ticket ABC-1234', 'what is ticket ABC-1234'),
    ).not.toBeNull()
    expect(liveRetrieval(vocab, 'not about AS9 today', 'not about AS9 today')).toBeNull()
  })
  it('opens on an identifier named only in the finals when said near the request subject', () => {
    const own = 'explain to me how the authentication works'
    const exchange = `${own}\nyeah\nall the authentication still goes through Apigee`
    expect(liveRetrieval(vocab, own, exchange)!.identifiers.map((i) => i.term)).toEqual(['Apigee'])
  })
  it.each([
    ['shares no subject word', 'we keep the values and at the end they are written back to AS9'],
    [
      'shares one only far from the identifier',
      'the token is fresh, and after we store everything and the planner accepts it all at the very end it goes to AS9',
    ],
  ])('stays closed when the final naming the identifier %s', (_, final) => {
    const own = 'what happens if the token drift becomes difficult?'
    expect(liveRetrieval(vocab, own, `${own}\n${final}`)).toBeNull()
  })
  it('weighs nothing else when the request itself names the identifier', () => {
    const own = 'what happens to AS9 then?'
    expect(liveRetrieval(vocab, own, `${own}\nunrelated chatter`)).not.toBeNull()
  })
  it('warms every doc word, most used first, with its family', () => {
    const w = warmSubject(vocab)
    expect(w).toHaveLength(vocab.topics.size)
    expect(vocab.topics.get(w[0].forms[0])).toBe(Math.max(...vocab.topics.values()))
    expect(w.find((t) => t.forms[0] === 'auth')?.forms).toEqual(
      expect.arrayContaining(['authentication']),
    )
  })
  it('uses every gate word as a subject word for a job with no reference doc and no glossary', () => {
    const bare = pastMeetingVocabulary(indexReferenceDoc(''), [], [])
    expect(liveRetrieval(bare, 'Atlas budget', 'Atlas budget')).toBeNull()
    expect(liveRetrieval(bare, 'Ledger_v2 budget', 'Ledger_v2 budget')).toEqual(
      expect.objectContaining({
        search: [['ledger v2', 'ledger underscore v2']],
        subject: [{ forms: ['budget'], said: 1 }],
      }),
    )
  })
})
