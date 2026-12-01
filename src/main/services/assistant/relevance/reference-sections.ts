import { GATE_THRESHOLD, candidateTerms, gateScore } from './lexical-gate'

// The job reference document as gateable sections: split once at Start, then per request only
// the sections the current exchange concerns are attached (background, never the agenda).

export interface ReferenceSection {
  index: number
  heading: string
  text: string
  terms: ReadonlySet<string>
}

/** A section the gate let through for one request, with the exchange terms that matched. */
export interface PulledSection {
  section: ReferenceSection
  matched: string[]
}

/** A markdown heading or a numbered line ("3.1 Request initiation"); a line ending in '.' or
 *  ':' is a sentence or a list lead-in, not a heading. */
const HEADING = /^\s*(#{1,6}\s+\S.{0,100}|\d+(\.\d+)*\.?\s+\S.{0,100})\s*$/
const MIN_HEADINGS = 3
const CHUNK_CHARS = 4000
const MAX_SECTIONS = 3
const MAX_CHARS = 16_000

function section(index: number, lines: string[]): ReferenceSection {
  const text = lines.join('\n').trim()
  const heading = (lines.find((l) => l.trim()) ?? '').trim().slice(0, 120)
  return { index, heading, text, terms: candidateTerms(text) }
}

function byHeadings(lines: string[]): string[][] {
  const groups: string[][] = [[]]
  for (const line of lines) {
    if (HEADING.test(line) && !/[.:]\s*$/.test(line)) groups.push([])
    groups[groups.length - 1].push(line)
  }
  return groups
}

function byChunks(lines: string[]): string[][] {
  const groups: string[][] = [[]]
  let size = 0
  for (const line of lines) {
    if (size + line.length > CHUNK_CHARS && size > 0) {
      groups.push([])
      size = 0
    }
    groups[groups.length - 1].push(line)
    size += line.length + 1
  }
  return groups
}

/** Splits a reference document into sections by its headings, or into fixed-size chunks when
 *  it has too few headings to split on. */
export function splitReferenceDoc(doc: string): ReferenceSection[] {
  const lines = doc.replace(/\r\n?/g, '\n').split('\n')
  const headed = byHeadings(lines)
  const groups = headed.length - 1 >= MIN_HEADINGS ? headed : byChunks(lines)
  return groups.filter((g) => g.join('').trim()).map((g, i) => section(i, g))
}

/** The sections that pass the gate for this exchange, best first, at most 3 and 16k chars. */
export function selectSections(
  sections: readonly ReferenceSection[],
  exchange: ReadonlyMap<string, number>,
): PulledSection[] {
  const scored = sections
    .map((s) => ({ section: s, ...gateScore(exchange, s.terms) }))
    .filter((s) => s.score >= GATE_THRESHOLD)
    .sort((a, b) => b.score - a.score || a.section.index - b.section.index)
  const pulled: PulledSection[] = []
  let chars = 0
  for (const { section: s, matched } of scored) {
    if (pulled.length === MAX_SECTIONS) break
    if (chars + s.text.length > MAX_CHARS) continue
    pulled.push({ section: s, matched })
    chars += s.text.length
  }
  return pulled
}
