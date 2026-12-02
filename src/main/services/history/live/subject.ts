import type { Database } from 'better-sqlite3'
import { historyStats } from './history-stats'
import type { SubjectTerm } from './policy'
import { textWords, usesForm } from './subject-match'

// The request's subject words weighed against the job's own history (docs/plans/
// past-meeting-gate-fix.md): how often the exchange says a word times how rare it is in the
// job's past transcripts, so "time stamp" outranks "table" in a job that says "table" in every
// meeting. Passages are then ranked by the subject words they share (`bySubject`).

export interface WeighedTerm {
  forms: string[]
  weight: number
  /** Each form as its lowercase words (subject-match.ts). */
  words: string[][]
}

const MAX_SUBJECT = 4
const MAX_SAID = 3

/** The heaviest subject terms; a term no past segment uses is dropped (it cannot match). */
export function weighSubject(
  db: Database,
  jobId: number,
  currentId: number,
  terms: readonly SubjectTerm[],
): WeighedTerm[] {
  if (!terms.length) return []
  const stats = historyStats(db, jobId, currentId)
  const weighed: WeighedTerm[] = []
  for (const t of terms) {
    const used = stats.used(t.forms)
    if (!used) continue
    weighed.push({
      forms: t.forms,
      weight: Math.min(t.said, MAX_SAID) * Math.log(stats.total / used),
      words: t.forms.map(textWords),
    })
  }
  return weighed.sort((a, b) => b.weight - a.weight).slice(0, MAX_SUBJECT)
}

/** Orders passages by the heaviest subject term each uses, then by the summed weight of all it
 *  uses; ties keep the given (bm25) order. A long passage naming many light words never beats
 *  one naming the request's heaviest word. */
export function bySubject<T extends { text: string }>(
  subject: readonly WeighedTerm[],
  rows: T[],
): T[] {
  return rows
    .map((row, i) => {
      const words = textWords(row.text)
      const used = subject.filter((t) => usesForm(words, t.words)).map((t) => t.weight)
      return { row, i, max: Math.max(0, ...used), sum: used.reduce((x, y) => x + y, 0) }
    })
    .sort((x, y) => y.max - x.max || y.sum - x.sum || x.i - y.i)
    .map(({ row }) => row)
}
