import { describe, expect, it } from 'vitest'
import { gateTerms, passesGate } from './lexical-gate'
import { indexReferenceDoc, splitReferenceDoc } from './reference-sections'
import { selectSections } from './section-ranking'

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

describe('section ranking', () => {
  const index = indexReferenceDoc(DOC)
  const pulled = (exchange: string): string[] =>
    selectSections(index, exchange).map((p) => p.section.heading)

  it('pulls the sections holding a named identifier, best first, with what they matched', () => {
    const exchange =
      'How does the AS9 writeback service authenticate through Apigee OAuth2 client credentials?'
    expect(pulled(exchange)[0]).toBe('2. Authentication')
    const [best] = selectSections(index, exchange)
    expect(best.matched).toEqual(
      expect.arrayContaining(['Apigee', 'writeback', 'oauth2', 'client']),
    )
  })
  it('never pulls a section that shares words but holds no named identifier', () => {
    expect(pulled('AS9: planner feedback ingestion and reviewer comments')).not.toContain(
      '4. Feedback agent',
    )
  })
  it('pulls nothing when the exchange names no identifier, however many words it shares', () => {
    expect(pulled('Can we talk about the agenda for the next meeting today?')).toEqual([])
    expect(pulled('Planner feedback ingestion summarises reviewer comments')).toEqual([])
    expect(pulled('Let us look at ATLAS for a moment')).toEqual([])
  })
  it('drops negated identifiers: "not about writeback" pulls nothing', () => {
    expect(pulled('A high level view please, not about writeback')).toEqual([])
  })
  it('caps the pulled text at 20k characters, with no section count cap', () => {
    const body = 'The AS9 service retries. '.repeat(160)
    const big = Array.from({ length: 12 }, (_, i) => `## Part ${i}\n${body}`).join('\n')
    const sections = selectSections(indexReferenceDoc(big), 'AS9 retries')
    const chars = sections.reduce((n, p) => n + p.section.text.length, 0)
    expect(sections.length).toBeGreaterThan(3)
    expect(chars).toBeLessThanOrEqual(20_000)
    expect(chars + sections[0].section.text.length).toBeGreaterThan(20_000)
  })
})

describe('past-meeting lexical gate', () => {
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
  it('drops negated terms', () => {
    expect(passesGate(gateTerms('not about writeback AS9'), 'writeback AS9')).toBe(false)
  })
})
