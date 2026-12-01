import { describe, expect, it } from 'vitest'
import { gateTerms, passesGate } from './lexical-gate'
import { selectSections, splitReferenceDoc } from './reference-sections'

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

describe('splitReferenceDoc', () => {
  it('splits on numbered and markdown headings, never on a line ending in a colon', () => {
    const sections = splitReferenceDoc(DOC)
    expect(sections.map((s) => s.heading)).toEqual([
      'Writeback Reference',
      '1. Writeback path',
      '2. Authentication',
      '## Timestamp drift',
      '4. Feedback agent',
    ])
    expect(sections[3].text).toContain('BOOMI_CONFLICT_THRESHOLD_SECONDS')
    expect(sections.map((s) => s.index)).toEqual([0, 1, 2, 3, 4])
  })
  it('falls back to bounded chunks when the document has too few headings', () => {
    const line = 'plain prose without any heading at all '.repeat(10)
    const sections = splitReferenceDoc(Array.from({ length: 30 }, () => line).join('\n'))
    expect(sections.length).toBeGreaterThan(1)
    for (const s of sections) expect(s.text.length).toBeLessThanOrEqual(4000 + line.length)
    expect(splitReferenceDoc('')).toEqual([])
  })
})

describe('relevance gate', () => {
  const sections = splitReferenceDoc(DOC)
  const pulled = (exchange: string): string[] =>
    selectSections(sections, gateTerms(exchange)).map((p) => p.section.heading)

  it('pulls the sections the exchange names, best first, with the matched terms', () => {
    const exchange =
      'How does the AS9 writeback service authenticate through Apigee OAuth2 client credentials?'
    expect(pulled(exchange)[0]).toBe('2. Authentication')
    const [best] = selectSections(sections, gateTerms(exchange))
    expect(best.matched).toEqual(expect.arrayContaining(['apigee', 'oauth2', 'writeback']))
  })
  it('pulls nothing when the exchange is on another subject or only shares common words', () => {
    expect(pulled('Can we talk about the agenda for the next meeting today?')).toEqual([])
    expect(pulled('Is this agentic or a deterministic workflow?')).toEqual([])
    // one shared name is not enough
    expect(pulled('Let us look at ATLAS for a moment')).toEqual([])
  })
  it('drops negated terms: "not about writeback" does not pull writeback sections', () => {
    expect(pulled('A high level view please, not about writeback AS9 Boomi Apigee')).toEqual([])
    expect(pulled("This isn't writeback AS9 Boomi, it is the planner feedback")).toEqual([])
  })
  it('weights identifier-shaped terms double', () => {
    const terms = gateTerms('versionNum AS9 writeback_change X-NxA-Service API Apigee')
    expect(terms.get('versionnum')).toBe(2)
    expect(terms.get('as9')).toBe(2)
    expect(terms.get('writeback_change')).toBe(2)
    expect(terms.get('x-nxa-service')).toBe(2)
    expect(terms.get('api')).toBe(1)
    expect(terms.get('apigee')).toBe(1)
    expect(passesGate(gateTerms('versionNum AS9 drift'), 'versionNum AS9 drift')).toBe(true)
  })
})
