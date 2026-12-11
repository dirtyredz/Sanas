import { describe, expect, it } from 'vitest'
import { jobBackgroundText } from '../prompts/prompts'
import { indexJobBackground, indexReferenceDoc, referenceGate } from './reference-gate'
import type { Job } from '@shared/types'

// docs/plans/as9-unprompted.md: a work meeting's Project scope + Glossary open for a request only
// when its exchange names an identifier from the frozen vocabulary (the background's own, its
// name-like glossary terms, the reference document's).

const job = {
  projectScope: 'AS9 writeback + Work Standards integration. Each row goes to writeback_change.',
} as Job
const glossary = [
  ['OLE', 'object linking used by the planner export'],
  ['PlannerSync', 'the nightly planner job'],
  ['Basic Auth', 'how the service signs in'],
].map(([term, note], id) => ({ id, jobId: 1, term, note }))
const platform = ['ATLAS', 'Constellation']
const reference = indexReferenceDoc(
  'The Boomi process calls NxA through Apigee with an X-NxA-Service header.',
  platform,
)
const background = indexJobBackground(
  jobBackgroundText(job, glossary),
  glossary.map((g) => g.term),
  reference,
  platform,
)
const opens = (exchange: string, index = background): boolean =>
  referenceGate(index, exchange).length > 0

describe('job background gate', () => {
  it('stays closed when the exchange names no identifier', () => {
    expect(opens('Is this agentic or just a deterministic workflow?')).toBe(false)
    expect(opens('Can we look at the ATLAS dashboard and the work standards page?')).toBe(false)
  })
  it.each([
    ['background identifier', 'Where does the AS nine data land?'],
    ['spoken code token', 'Is it in writeback underscore change?'],
    ['glossary term', 'Do we still need basic auth there?'],
    ['camel-case glossary term', 'What does PlannerSync return?'],
    ['reference identifier', 'Who owns the Boomi process?'],
  ])('opens on a %s', (_, exchange) => {
    expect(opens(exchange)).toBe(true)
  })
  it('stays closed on a negated mention', () => {
    expect(opens('This is not about AS9 at all.')).toBe(false)
  })
  it('derives its vocabulary from the background alone for a job without a reference document', () => {
    const own = indexJobBackground(
      jobBackgroundText(job, glossary),
      glossary.map((g) => g.term),
      indexReferenceDoc(''),
      platform,
    )
    expect(opens('Where does the AS9 data land?', own)).toBe(true)
    expect(opens('Who owns the Boomi process?', own)).toBe(false)
  })
  it('keeps the complete block and nothing for an empty background', () => {
    expect(background.text).toContain('## Project scope\nAS9 writeback')
    expect(background.text).toContain('# Glossary\n- OLE: object linking')
    expect(background.text).toContain('- Basic Auth: how the service signs in')
    expect(indexJobBackground('', ['OLE'], reference, platform)).toEqual({
      text: '',
      identifiers: [],
    })
  })
})
