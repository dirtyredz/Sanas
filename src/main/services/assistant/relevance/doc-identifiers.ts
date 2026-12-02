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
  /** Lowercase written and spoken alternatives for search ("as9", "as nine", "a s nine"). */
  forms: string[]
}

const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen']
const ONES = [...DIGIT_WORDS, ...TEENS, 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const MAX_FORMS = 6

const under100 = (n: number): string =>
  n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '')
const under1000 = (n: number): string =>
  [n >= 100 ? `${ONES[Math.floor(n / 100)]} hundred` : '', n % 100 ? under100(n % 100) : '']
    .filter(Boolean)
    .join(' ')

/** How a number from 1,000 to 999,999 is said: "seven thousand two hundred", and for a
 *  four-digit round hundred also "seventy two hundred". */
export function spokenNumbers(n: number): string[] {
  if (!Number.isInteger(n) || n < 1000 || n > 999_999) return []
  const forms = [`${under1000(Math.floor(n / 1000))} thousand ${under1000(n % 1000)}`.trim()]
  if (n < 10_000 && n % 100 === 0 && n % 1000 !== 0) forms.push(`${under100(n / 100)} hundred`)
  return forms
}
/** A word of 6+ letters ending -ent/-ant or -ence/-ance: the two vowels are a common
 *  misspelling and mishearing of each other ("emergant"). */
const VOWEL_SUFFIX = /^(\p{L}{3,})([ae])(nce|nt)$/iu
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

const isAcronym = (s: string): boolean => /^\p{Lu}{2,3}$/u.test(s)

function subpartPattern(sub: string): string {
  if (/^\d$/.test(sub)) return `(?:${sub}|${DIGIT_WORDS[Number(sub)]})`
  if (/^\d{4,}$/.test(sub)) {
    const spoken = spokenNumbers(Number(sub)).map((f) => f.split(' ').join('[\\s-]+'))
    return `(?:${[`${sub.slice(0, -3)}[,\\s]?${sub.slice(-3)}`, ...spoken].join('|')})`
  }
  // a short acronym is often transcribed letter by letter ("a s nine", "n x a")
  if (isAcronym(sub)) return [...sub].map(escape).join('\\s?')
  const vowel = VOWEL_SUFFIX.exec(sub)
  if (vowel) return `${escape(vowel[1])}[ae]${vowel[3]}`
  return escape(sub)
}

const spokenDigit = (s: string): string => (/^\d$/.test(s) ? DIGIT_WORDS[Number(s)] : s)

/** Written and spoken alternatives of one separator-free part. */
function partForms(p: string, loose: boolean): string[] {
  const out = [p]
  const camel = p.split(CAMEL_SEAM)
  if (loose && camel.length > 1) out.push(camel.join(' '))
  const seams = p.split(DIGIT_SEAM)
  if (seams.length > 1) {
    out.push(seams.join(' '), seams.map(spokenDigit).join(' '))
    const letters = seams.map((s) => (isAcronym(s) ? [...s].join(' ') : s))
    if (seams.some(isAcronym)) out.push(letters.map(spokenDigit).join(' '), letters.join(' '))
  }
  if (/^\d{4,}$/.test(p)) out.push(`${p.slice(0, -3)} ${p.slice(-3)}`, ...spokenNumbers(Number(p)))
  const vowel = VOWEL_SUFFIX.exec(p)
  if (vowel) out.push(vowel[1] + (vowel[2].toLowerCase() === 'a' ? 'e' : 'a') + vowel[3])
  return out
}

/** The search forms of a term's spellings, lowercase and bounded. */
function formsOf(spellings: readonly string[], loose: boolean): string[] {
  const out: string[] = []
  for (const s of spellings)
    for (const raw of loose && s.includes(' ') ? [s.replace(/ /g, ''), s] : [s]) {
      const ps = parts(raw)
      if (ps.length === 1) out.push(...partForms(ps[0], loose))
      else {
        out.push(ps.join(' '))
        if (raw.includes('_')) out.push(ps.join(' underscore '))
      }
    }
  return [...new Set(out.map((f) => f.toLowerCase()))].slice(0, MAX_FORMS)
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
  const patterns = spellings.map((s) =>
    loose
      ? s
          .split(' ')
          .map((w) => formPattern(w, true))
          .join('[\\s_-]?')
      : formPattern(s, false),
  )
  return {
    term,
    pattern: new RegExp(`${START}(?:${patterns.join('|')})${END}`, 'iu'),
    forms: formsOf(spellings, loose),
  }
}

function codeShaped(raw: string): boolean {
  const core = raw.replace(/^[_.-]+|[_.-]+$/g, '')
  return (
    core.length >= 3 &&
    /\p{L}/u.test(core) &&
    (/[\d_]/.test(core) || /\p{Ll}\p{Lu}/u.test(core) || /-\p{Lu}/u.test(core))
  )
}

const isNumberId = (raw: string): boolean => /^\d{4,}$/.test(raw) && !YEAR.test(raw)
const trimSeparators = (raw: string): string => raw.replace(/^[_.-]+|[_.-]+$/g, '')
const GENERIC = new Set([...COMMON_WORDS, ...GENERIC_TERMS])

/** Whether a candidate term names a platform term (`platform` adds the job's own name and
 *  company). */
export function namesPlatform(platform: readonly string[]): (raw: string) => boolean {
  const platformWords = [...PLATFORM_TERMS, ...platform]
    .filter((p) => p.trim())
    .map((p) => ` ${normalized(p)} `)
  return (raw) => {
    const n = ` ${normalized(raw)} `
    return platformWords.some((p) => p.includes(n.trimEnd()) || n.includes(p))
  }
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
  const isPlatform = namesPlatform(platform)
  const found = new Map<string, DocIdentifier>()
  for (const raw of all) {
    const key = raw.toLowerCase()
    if (found.has(key) || GENERIC.has(key)) continue
    const properNoun =
      /^\p{Lu}\p{Ll}{3,}$/u.test(raw) && (counts.get(raw) ?? 0) >= 2 && !lowercase.has(key)
    if (!(codeShaped(raw) || properNoun || isNumberId(raw)) || isPlatform(raw)) continue
    found.set(key, identifier(trimSeparators(raw), [raw], false))
  }
  for (const entry of SUBJECT_TERMS) {
    const spellings = entry.split('|')
    const id = identifier(spellings[0].replace(/ /g, ''), spellings, true)
    const inDoc = identifier(id.term, [spellings[0]], true).pattern.test(doc)
    if (inDoc) found.set(id.term.toLowerCase(), id)
  }
  return [...found.values()]
}

/** Identifiers any text names by shape alone: code-shaped tokens and numbers of 4+ digits that
 *  are not years, minus generic and platform terms. No proper nouns: a speaker's name would
 *  become one. */
export function shapedIdentifiers(text: string, platform: readonly string[] = []): DocIdentifier[] {
  const isPlatform = namesPlatform(platform)
  const found = new Map<string, DocIdentifier>()
  for (const raw of tokens(text)) {
    const key = raw.toLowerCase()
    if (found.has(key) || GENERIC.has(key) || !(codeShaped(raw) || isNumberId(raw))) continue
    if (isPlatform(raw)) continue
    found.set(key, identifier(trimSeparators(raw), [raw], false))
  }
  return [...found.values()]
}

/** A glossary term as an identifier, matched with its spoken forms like a curated subject term.
 *  Only a name-like term qualifies (a capital, a digit or a separator: "Basic Auth", "AS9");
 *  plain lowercase vocabulary, all-generic words and platform terms do not. A bare capitalised
 *  single word ("Sam", "Boomi") may be a person's name, so it counts only when the reference
 *  document writes it (`doc`); a shaped term ("AS9", "NxA", "X-Service") or a phrase always does. */
export function termIdentifier(
  term: string,
  platform: readonly string[] = [],
  doc = '',
): DocIdentifier | null {
  const t = term.trim().replace(/\s+/g, ' ')
  const generic = normalized(t)
    .split(' ')
    .every((w) => GENERIC.has(w))
  if (t.length < 2 || !/[\p{Lu}\d_-]/u.test(t) || generic || namesPlatform(platform)(t)) return null
  const id = identifier(t.replace(/ /g, ''), [t], true)
  const bareName = !t.includes(' ') && !/[\d_-]|.\p{Lu}/u.test(t)
  return bareName && !id.pattern.test(doc) ? null : id
}

/** The identifiers the exchange names outside a negation ("not about writeback" names none). */
export function namedIdentifiers(
  identifiers: readonly DocIdentifier[],
  exchange: string,
): DocIdentifier[] {
  const text = maskNegated(exchange)
  return identifiers.filter((id) => id.pattern.test(text))
}
