import type { FtsMatch } from '../../fts-query'

// The live past-meeting search expression (docs/plans/past-meeting-gate-fix.md). Unlike
// ftsAnyOf (library search), a term's alternatives stay whole phrases: "a s nine" must not
// flatten to a broad search for "nine". Every phrase is quoted alphanumeric words, so no input
// reaches the FTS5 operator grammar; counts are bounded.

const MAX_GROUPS = 8
const MAX_ALTERNATIVES = 6
const MAX_PHRASE_WORDS = 6

/** Any phrase of any group may match; bm25 ranks rows matching more of them first. Null when
 *  nothing searchable is left. */
export function liveMatch(groups: readonly (readonly string[])[]): FtsMatch | null {
  const phrases = groups
    .slice(0, MAX_GROUPS)
    .flatMap((group) =>
      group
        .slice(0, MAX_ALTERNATIVES)
        .map((alt) =>
          (alt.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, MAX_PHRASE_WORDS).join(' '),
        ),
    )
  const unique = [...new Set(phrases.filter(Boolean))]
  return unique.length ? (unique.map((p) => `"${p}"`).join(' OR ') as FtsMatch) : null
}

/** Rows matching one of `required` and one of `subject` (both as `liveMatch`). */
export function liveMatchBoth(
  required: readonly (readonly string[])[],
  subject: readonly (readonly string[])[],
): FtsMatch | null {
  const [a, b] = [liveMatch(required), liveMatch(subject)]
  return a && b ? (`(${a}) AND (${b})` as FtsMatch) : null
}
