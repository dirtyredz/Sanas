// Subject-word matching by tokens, not per-term RegExp (docs/plans/past-meeting-gate-fix.md):
// compiling a fresh Unicode RegExp per subject word cost milliseconds inside the 10 ms
// retrieval budget. A form ("auth", "time stamp") matches whole words in order; its last word
// may carry an inflection ("tokens", "refreshed").

const WORD = /[\p{L}\p{N}]+/gu
const SUFFIXES = ['s', 'es', 'ed', 'ing']

/** The lowercase words of a text, in order. */
export function textWords(text: string): string[] {
  return text.toLowerCase().match(WORD) ?? []
}

const matchesLast = (word: string, last: string): boolean =>
  word === last || (word.startsWith(last) && SUFFIXES.includes(word.slice(last.length)))

/** True when `words` contains one of the forms (each given as its words). */
export function usesForm(words: readonly string[], forms: readonly (readonly string[])[]): boolean {
  for (const form of forms) {
    if (!form.length) continue
    const lastAt = form.length - 1
    for (let i = 0; i + lastAt < words.length; i++) {
      let j = 0
      while (j < lastAt && words[i + j] === form[j]) j++
      if (j === lastAt && matchesLast(words[i + lastAt], form[lastAt])) return true
    }
  }
  return false
}
