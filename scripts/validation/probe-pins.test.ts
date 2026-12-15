import { describe, expect, it } from 'vitest'
import { removeProbePin } from './probe-pins.mjs'

type FakeRow = { text: string; clicked: boolean }

/** Pins in popover order; a Remove click deletes its own row, as the real list does. The row
 *  with no span is the Add-note footer. */
function fakeDoc(pins: string[]) {
  const rows: FakeRow[] = pins.map((text) => ({ text, clicked: false }))
  const el = (row: FakeRow) => ({
    querySelector: (sel: string) =>
      sel === 'span'
        ? { textContent: ' ' + row.text + ' ' }
        : { click: () => rows.splice(rows.indexOf(row), 1) },
  })
  const footer = { querySelector: (sel: string) => (sel === 'span' ? null : { click: () => {} }) }
  return {
    rows,
    doc: { querySelectorAll: () => [...rows.map(el), footer] },
  }
}

const note = 'validation note'
// The probe ships this function as source into the page, so test the serialised form.
const run = (doc: unknown, rows: number, matches: number) =>
  new Function('return ' + String(removeProbePin))()(doc, note, rows, matches) as boolean

describe('removeProbePin', () => {
  it('removes only the probe pin and keeps every original pin', () => {
    const { doc, rows } = fakeDoc(['a', 'b', note, 'c'])
    expect(run(doc, 3, 0)).toBe(true)
    expect(rows.map((r) => r.text)).toEqual(['a', 'b', 'c'])
  })
  it('removes the newest of identically-texted pins', () => {
    const { doc, rows } = fakeDoc([note, 'a', note])
    expect(run(doc, 2, 1)).toBe(true)
    expect(rows.map((r) => r.text)).toEqual([note, 'a'])
  })
  it('removes nothing when the probe pin did not appear', () => {
    const { doc, rows } = fakeDoc(['a', 'b'])
    expect(run(doc, 2, 0)).toBe(false)
    expect(rows).toHaveLength(2)
  })
  it('removes nothing when the list changed by more than the probe pin', () => {
    const { doc, rows } = fakeDoc(['a', note, 'other'])
    expect(run(doc, 1, 0)).toBe(false)
    const dup = fakeDoc([note, note])
    expect(run(dup.doc, 0, 0)).toBe(false)
    expect(rows).toHaveLength(3)
    expect(dup.rows).toHaveLength(2)
  })
})
