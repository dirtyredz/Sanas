import frozen from './rubric.json'

// The frozen, deterministic relevance rubric (rubric.json): unprompted AS9/writeback mentions
// and agree-with-the-last-speaker openings. Pure; the replay driver feeds it answers plus the
// frozen time-bounded transcript context from the dataset.

export type Rubric = typeof frozen
export const RUBRIC: Rubric = frozen

export interface RowScore {
  suppressed: boolean
  /** Terms the answer used (deduplicated, lower-cased). */
  terms: string[]
  /** Terms the answer used that the context did not. */
  unprompted: boolean
  agreeOpening: boolean
  opener: string | null
}

function termPattern(r: Rubric): RegExp {
  return new RegExp(r.unprompted.terms.join('|'), r.unprompted.flags + 'g')
}

function matches(re: RegExp, text: string): string[] {
  return [...new Set([...text.matchAll(re)].map((m) => m[0].toLowerCase()))]
}

/** One answer against its frozen context (transcript in the time bound + request text). */
export function scoreAnswer(answer: string, context: string, r: Rubric = RUBRIC): RowScore {
  if (answer.trimStart().startsWith(r.suppressed.prefix))
    return { suppressed: true, terms: [], unprompted: false, agreeOpening: false, opener: null }
  const terms = matches(termPattern(r), answer)
  const opener = new RegExp(r.agreeOpening.pattern, r.agreeOpening.flags).exec(answer)
  return {
    suppressed: false,
    terms,
    unprompted: terms.length > 0 && matches(termPattern(r), context).length === 0,
    agreeOpening: opener !== null,
    opener: opener ? opener[0] : null,
  }
}

export interface RateSummary {
  rows: number
  answered: number
  suppressed: number
  failed: number
  mentions: number
  unprompted: number
  agree: number
  unpromptedPct: number
  agreePct: number
  mentionPct: number
}

/** Rates over answered rows (suppressed and failed rows are counted, never in the base). */
export function summarize(rows: readonly { score: RowScore | null }[]): RateSummary {
  const scored = rows.filter((r) => r.score && !r.score.suppressed).map((r) => r.score!)
  const pct = (n: number): number =>
    scored.length ? Math.round((1000 * n) / scored.length) / 10 : 0
  const mentions = scored.filter((s) => s.terms.length).length
  const unprompted = scored.filter((s) => s.unprompted).length
  const agree = scored.filter((s) => s.agreeOpening).length
  return {
    rows: rows.length,
    answered: scored.length,
    suppressed: rows.filter((r) => r.score?.suppressed).length,
    failed: rows.filter((r) => !r.score).length,
    mentions,
    unprompted,
    agree,
    unpromptedPct: pct(unprompted),
    agreePct: pct(agree),
    mentionPct: pct(mentions),
  }
}
