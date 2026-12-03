import { describe, expect, it } from 'vitest'
import { gateTerms } from './lexical-gate'
import { indexReferenceDoc, referenceGate } from './reference-gate'

const DOC = [
  'Writeback Reference',
  'Status: verified.',
  '1. Writeback path',
  'ATLAS sends planner changes through the AS9 writeback service, Boomi, Apigee and NxA.',
  '2. Authentication',
  'Apigee OAuth2 client credentials; the writeback service forwards the Azure bearer token.',
  '3. Conflicts:',
  '## Timestamp drift',
  'A stale versionNum conflict retries within BOOMI_CONFLICT_THRESHOLD_SECONDS drift.',
  '4. Feedback agent',
  'Planner feedback ingestion summarises reviewer comments for the package creator.',
].join('\n')

describe('reference gate', () => {
  const index = indexReferenceDoc(DOC)
  const gate = (exchange: string): string[] => referenceGate(index, exchange)

  it('keeps the whole document and opens on any identifier the exchange names', () => {
    expect(index.text).toBe(DOC)
    expect(gate('How does the AS9 writeback service authenticate through Apigee?')).toEqual(
      expect.arrayContaining(['AS9', 'Apigee']),
    )
  })
  it('stays closed when the exchange names no identifier, however many words it shares', () => {
    expect(gate('Can we talk about the agenda for the next meeting today?')).toEqual([])
    expect(gate('Planner feedback ingestion summarises reviewer comments')).toEqual([])
    expect(gate('Let us look at ATLAS for a moment')).toEqual([])
  })
  it('drops negated identifiers: "not about writeback" stays closed', () => {
    expect(gate('A high level view please, not about writeback')).toEqual([])
  })
})

describe('gate words', () => {
  it('keeps specific words in order, without common English, short or negated words', () => {
    expect(gateTerms('Can we review the versionNum AS9 drift, not about writeback today')).toEqual([
      'review',
      'versionnum',
      'as9',
      'drift',
    ])
  })
})
