import { COMMON_WORDS } from './common-words'
import { GENERIC_TERMS, PLATFORM_TERMS, SUBJECT_TERMS } from './identifier-terms'
import { maskNegated, tokens } from './lexical-gate'

// The reference-doc identifier gate (docs/plans/relevance-ask-chat-screenshots.md, A2 gate (c)):
// the document opens for a request only when its exchange names one of the document's own
// identifiers (AS9, Boomi, X-NxA-Service, 7200), never on shared vocabulary. Identifiers are
// derived once at Start from the document's shapes, curated by the committed lists in
// identifier-terms.ts, and matched with their spoken forms ("AS nine", "writeback underscore
// change", "7,200").

export interface DocIdentifier {
  /** The identifier as the document (or the curated list) writes it. */
  term: string
  pattern: RegExp
}

const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** Separators a code token may be spoken or typed with; a plain space does not join its parts. */
const SPOKEN_SEPARATOR = '(?:\\s?(?:[_.-]|underscore|dot|dash|hyphen)\\s?|)'
const START = '(?<![\\p{L}\\p{N}])'
const END = '(?:s|es|ed|ing|ation)?(?![\\p{L}\\p{N}])'
const YEAR = /^(19|20)\d\d$/

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const CAMEL_SEAM = /(?<=\p{Ll})(?=\p{Lu})/u
const DIGIT_SEAM = /(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/u

/** A code token's separator-delimited parts. */
const parts = (raw: string): string[] => raw.split(/[_.\s-]+/).filter(Boolean)

function subpartPattern(sub: string): string {
  if (/^\d$/.test(sub)) return `(?:${sub}|${DIGIT_WORDS[Number(sub)]})`
  if (/^\d{4,}$/.test(sub)) return `${escape(sub.slice(0, -3))},?${sub.slice(-3)}`
  // a short acronym is often transcribed letter by letter ("a s nine", "n x a")
  if (/^\p{Lu}{2,3}$/u.test(sub)) return [...sub].map(escape).join('\\s?')
  return escape(sub)
}

/** The spoken-form pattern of one written form: parts joined by a spoken separator, a
 *  letter/digit seam by an optional space ("AS 9"), a camel-case seam by an optional space only
 *  for curated terms ("version num"): a derived "filePath" must not open on "file path". */
function formPattern(raw: string, loose: boolean): string {
  const camelJoin = loose ? '\\s?' : ''
  return parts(raw)
    .map((p) =>
      p
        .split(CAMEL_SEAM)
        .map((c) => c.split(DIGIT_SEAM).map(subpartPattern).join('\\s?'))
        .join(camelJoin),
    )
    .join(SPOKEN_SEPARATOR)
}

/** Lowercase words of a term, for comparing it with platform names. */
const normalized = (raw: string): string =>
  parts(raw)
    .flatMap((p) => p.split(CAMEL_SEAM))
    .map((w) => w.toLowerCase())
    .join(' ')

function identifier(term: string, spellings: string[], loose: boolean): DocIdentifier {
  // curated terms write an optional separator as a space; derived code tokens never join on one
  const forms = spellings.map((s) =>
    loose
      ? s
          .split(' ')
          .map((w) => formPattern(w, true))
          .join('[\\s_-]?')
      : formPattern(s, false),
  )
  return { term, pattern: new RegExp(`${START}(?:${forms.join('|')})${END}`, 'iu') }
}

function codeShaped(raw: string): boolean {
  const core = raw.replace(/^[_.-]+|[_.-]+$/g, '')
  return (
    core.length >= 3 &&
    /\p{L}/u.test(core) &&
    (/[\d_]/.test(core) || /\p{Ll}\p{Lu}/u.test(core) || /-\p{Lu}/u.test(core))
  )
}

/** How often each capitalised word appears mid-sentence: a heading or a sentence start
 *  capitalises any English word ("Purpose", "Investigate"); a name stays capitalised inside one. */
function midSentenceCounts(doc: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const m of doc.matchAll(/(?<=[\p{L}\p{N},;)/&][ \t]+)\p{Lu}\p{Ll}+(?![\p{L}\p{N}])/gu))
    counts.set(m[0], (counts.get(m[0]) ?? 0) + 1)
  return counts
}

/** The document's identifiers: code-shaped tokens, proper nouns it never writes in lowercase
 *  (at least twice mid-sentence), and numbers of 4+ digits that are not years; minus common and
 *  generic words and anything naming a platform term (`platform` adds the job's own name and
 *  company); plus the curated subject terms the document contains. */
export function deriveIdentifiers(doc: string, platform: readonly string[] = []): DocIdentifier[] {
  const all = tokens(doc)
  const lowercase = new Set(all.filter((t) => /^\p{Ll}/u.test(t)))
  const counts = midSentenceCounts(doc)
  const generic = new Set([...COMMON_WORDS, ...GENERIC_TERMS])
  const platformWords = [...PLATFORM_TERMS, ...platform]
    .filter((p) => p.trim())
    .map((p) => ` ${normalized(p)} `)
  const namesPlatform = (raw: string): boolean => {
    const n = ` ${normalized(raw)} `
    return platformWords.some((p) => p.includes(n.trimEnd()) || n.includes(p))
  }
  const found = new Map<string, DocIdentifier>()
  for (const raw of all) {
    const key = raw.toLowerCase()
    if (found.has(key) || generic.has(key)) continue
    const properNoun =
      /^\p{Lu}\p{Ll}{3,}$/u.test(raw) && (counts.get(raw) ?? 0) >= 2 && !lowercase.has(key)
    const number = /^\d{4,}$/.test(raw) && !YEAR.test(raw)
    if (!(codeShaped(raw) || properNoun || number) || namesPlatform(raw)) continue
    found.set(key, identifier(raw.replace(/^[_.-]+|[_.-]+$/g, ''), [raw], false))
  }
  for (const entry of SUBJECT_TERMS) {
    const spellings = entry.split('|')
    const id = identifier(spellings[0].replace(/ /g, ''), spellings, true)
    const inDoc = identifier(id.term, [spellings[0]], true).pattern.test(doc)
    if (inDoc) found.set(id.term.toLowerCase(), id)
  }
  return [...found.values()]
}

/** The identifiers the exchange names outside a negation ("not about writeback" names none). */
export function namedIdentifiers(
  identifiers: readonly DocIdentifier[],
  exchange: string,
): DocIdentifier[] {
  const text = maskNegated(exchange)
  return identifiers.filter((id) => id.pattern.test(text))
}
