// Renderer-side cleanup for the steering probe: finds the one pin the probe created and activates
// its Remove control inside a single evaluate, so a scrolling or re-rendering popover can never
// redirect the click to the owner's own pins. Self-contained: it is serialised into the page.

/** `before`: pin row count and count of rows already carrying `note`, taken before pinning.
 *  Removes a pin only when the list shows exactly one new row, and it carries `note`.
 *  Returns true when that pin's Remove control was activated. */
export function removeProbePin(doc, note, beforeRows, beforeMatches) {
  const rows = [...doc.querySelectorAll('.pin-popover .context-actions')].filter((r) =>
    r.querySelector('span'),
  )
  const matches = rows.filter((r) => r.querySelector('span').textContent.trim() === note)
  if (rows.length !== beforeRows + 1 || matches.length !== beforeMatches + 1) return false
  const remove = matches[matches.length - 1].querySelector('button')
  if (!remove) return false
  remove.click()
  return true
}
