// Pure helper for the steering probe's context-attachment cleanup: decides which pin, if any,
// the probe created, so the owner's own pins are never removed.

/** before/after: pin texts in popover order. Returns the 0-based index of the probe's pin, or
 *  null when the pin set does not show exactly one new pin carrying `note`. */
export function probePinIndex(before, after, note) {
  const count = (list) => list.filter((t) => t.trim() === note).length
  if (after.length !== before.length + 1 || count(after) !== count(before) + 1) return null
  return after.map((t) => t.trim()).lastIndexOf(note)
}
