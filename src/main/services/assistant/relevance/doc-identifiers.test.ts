import { describe, expect, it } from 'vitest'
import { deriveIdentifiers, namedIdentifiers } from './doc-identifiers'
import { indexReferenceDoc } from './reference-sections'
import { selectSections } from './section-ranking'

// A2 gate (c), docs/plans/relevance-ask-chat-screenshots.md: the reference document opens only
// when the exchange names one of its own identifiers, never on the platform the job runs on or
// on generic technology words (owner ask: background, never the agenda).

const DOC = [
  '# AS9 writeback reference',
  'ATLAS and the Work Package Creator (WPC) send planner changes through the AS9 writeback service.',
  'The service calls Boomi through Apigee, and Boomi calls NxA with an X-NxA-Service header.',
  'Rows land in writeback_change; the filePath column holds the payload, and WPC_Export reads it.',
  'Each row stores the work standards revision, and Postgres keeps an emergent flag in Postgres.',
  'The RAI review used MCP, the API returns JSON, and LangChain with Graph runs it; Graph is optional.',
  'Retries stop after 7200 seconds.',
].join('\n')
const ids = deriveIdentifiers(DOC, ['Constellation', 'NUCOWM Work Package Creator'])
const named = (exchange: string): string[] => namedIdentifiers(ids, exchange).map((i) => i.term)

describe('deriveIdentifiers', () => {
  it('derives code-shaped tokens, numbers and the curated subject terms the doc holds', () => {
    expect(ids.map((i) => i.term)).toEqual(
      expect.arrayContaining([
        'AS9',
        'X-NxA-Service',
        'writeback_change',
        'filePath',
        '7200',
        'writeback',
        'Boomi',
        'Apigee',
        'NxA',
        'emergent',
      ]),
    )
  })
  it('never derives the platform, the job name or generic technology words', () => {
    const terms = ids.map((i) => i.term.toLowerCase())
    for (const word of [
      'atlas',
      'wpc',
      'wpc_export',
      'work',
      'package',
      'creator',
      'standards',
      'rai',
      'mcp',
      'api',
      'json',
      'postgres',
      'langchain',
      'graph',
      'constellation',
    ])
      expect(terms).not.toContain(word)
  })
  it('adds a subject term only when the document itself holds it', () => {
    const terms = deriveIdentifiers('Planner feedback for reviewers.').map((i) => i.term)
    expect(terms).not.toContain('Boomi')
    expect(terms).not.toContain('writeback')
  })
})

describe('namedIdentifiers', () => {
  it('matches spoken and typed forms', () => {
    expect(named('Does the AS nine service retry?')).toContain('AS9')
    expect(named('so a s 9 then')).toContain('AS9')
    expect(named('what goes into writeback underscore change')).toContain('writeback_change')
    expect(named('the writeback-change table')).toContain('writeback_change')
    expect(named('how do we write back the plan')).toContain('writeback')
    expect(named('is it an emergant work order')).toContain('emergent')
    expect(named('after 7,200 seconds')).toContain('7200')
    expect(named('the x-nxa-service header')).toContain('X-NxA-Service')
  })
  it('keeps derived camelCase strict: "file path" is not filePath', () => {
    expect(named('which file path do we use')).toEqual([])
    expect(named('the filepath column')).toEqual(['filePath'])
  })
  it('never opens on the platform or generic words', () => {
    for (const exchange of [
      'ATLAS is slow today',
      'the WPC screens',
      'Work Package Creator demo',
      'our work standards review',
      'RAI sign-off',
      'an MCP server',
      'the API returns JSON',
      'stored in Postgres',
      'LangChain or a Graph agent',
    ])
      expect(named(exchange)).toEqual([])
  })
  it('drops identifiers named within reach of a negation', () => {
    expect(named('a high level view please, not about writeback')).toEqual([])
    expect(named("this isn't AS9, it is the planner feedback")).toEqual([])
    expect(named('not the planner part, the AS9 part')).toEqual(['AS9'])
  })
})

describe('the document gate', () => {
  it('never opens for a job with no reference document', () => {
    expect(selectSections(indexReferenceDoc(''), 'AS9 writeback Boomi Apigee 7200')).toEqual([])
  })
  it('never opens for a document whose only shared words are generic', () => {
    const index = indexReferenceDoc(DOC)
    expect(selectSections(index, 'ATLAS WPC API JSON Postgres LangChain Graph MCP RAI')).toEqual([])
    expect(selectSections(index, 'the AS9 service').length).toBe(1)
  })
})
