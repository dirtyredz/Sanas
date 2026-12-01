import { deriveIdentifiers, type DocIdentifier } from './doc-identifiers'
import { termCounts } from './lexical-gate'

// The job reference document as gated background (docs/plans/relevance-ask-chat-screenshots.md,
// A2 gate (c)): split into sections and its identifiers derived once at Start; per request the
// identifier gate decides WHETHER the document is attached at all, and the sections are then
// ranked by what the exchange names (background, never the agenda).

export interface ReferenceSection {
  index: number
  heading: string
  text: string
  /** Lowercase term -> occurrences. */
  terms: ReadonlyMap<string, number>
}

/** A section attached to one request, with the identifiers and exchange terms it matched. */
export interface PulledSection {
  section: ReferenceSection
  matched: string[]
}

/** A markdown heading or a numbered line ("3.1 Request initiation"); a line ending in '.' or
 *  ':' is a sentence or a list lead-in, not a heading. */
const HEADING = /^\s*(#{1,6}\s+\S.{0,100}|\d+(\.\d+)*\.?\s+\S.{0,100})\s*$/
const MIN_HEADINGS = 3
const CHUNK_CHARS = 4000

function section(index: number, lines: string[]): ReferenceSection {
  const text = lines.join('\n').trim()
  const heading = (lines.find((l) => l.trim()) ?? '').trim().slice(0, 120)
  return { index, heading, text, terms: termCounts(text) }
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

/** The job's reference document, prepared at Start. */
export interface ReferenceIndex {
  sections: readonly ReferenceSection[]
  identifiers: readonly DocIdentifier[]
}

/** Splits the document and derives its identifiers; `platform` names the job's own platform
 *  (its name and company line), which never opens the gate. */
export function indexReferenceDoc(doc: string, platform: readonly string[] = []): ReferenceIndex {
  return { sections: splitReferenceDoc(doc), identifiers: deriveIdentifiers(doc, platform) }
}
