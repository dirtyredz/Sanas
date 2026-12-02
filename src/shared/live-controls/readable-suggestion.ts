// The cross-process definition of "a suggestion a person can read". Main stamps the first
// readable broadcast and the overlay acknowledges visibility from the same predicate, so
// the two sides can never disagree about what counts as shown.

/** What an automatic suggestion outputs when it has nothing new and useful to say. */
export const NO_SUGGESTION = '<none>'

/** True for the no-op output (and the older bare NONE, tolerated from the model). */
export function isNoSuggestion(text: string): boolean {
  const t = text.trim().toLowerCase()
  return t === '' || t === NO_SUGGESTION || /^\**none\**\.?$/.test(t)
}

/** While streaming: could this prefix still turn out to be the no-op? If so, nothing is
 *  shown yet, so a declined suggestion never flashes on screen. */
export function couldBeNoSuggestion(prefix: string): boolean {
  const t = prefix.trim().toLowerCase()
  return NO_SUGGESTION.startsWith(t) || 'none'.startsWith(t.replace(/^\*+/, ''))
}

/** True when broadcast text shows something a person can read: not the no-op, not only
 *  Markdown delimiters, filler markers or whitespace. */
export function hasReadableText(text: string): boolean {
  if (isNoSuggestion(text)) return false
  return /[\p{L}\p{N}]/u.test(stripControlTags(text))
}

/** Remove model control markup that is never suggestion prose: any well-formed
 *  lowercase/underscore tag (`<reasoning>`, `<thinking_mode>`...). Paired blocks lose their
 *  content; an unclosed open tag (not glued to a word, so `List<string>` is untouched)
 *  drops everything after it, since a dangling reasoning block must not leak as a
 *  suggestion; leftover close tags and `<none>` are removed. Other angle brackets stay. */
function stripControlTags(text: string): string {
  return text
    .replace(/<([a-z_]+)>[\s\S]*?<\/\1>/g, '')
    .replace(/(?<![\p{L}\p{N}])<[a-z_]+>[\s\S]*$/u, '')
    .replace(/<\/[a-z_]+>|<none>/gi, '')
}
