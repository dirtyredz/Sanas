import { LOCAL_SHORTCUTS } from '../../../lib/overlay-shortcuts'
type ShortcutAction = (typeof LOCAL_SHORTCUTS)[number]['target']
export interface ShortcutKey {
  key: string
  code?: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
  isComposing?: boolean
}

/** The overlay's reserved chords. They work inside draft fields too (none of them types a
 *  character there), but never during IME composition, and ordinary typing, selection,
 *  clipboard keys and arrows are never claimed. */
export function overlayShortcut(e: ShortcutKey): ShortcutAction | null {
  if (e.isComposing || e.key === 'Process') return null
  if (e.key === 'Escape') {
    return e.ctrlKey || e.altKey || e.shiftKey || e.metaKey ? null : 'escape'
  }
  if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return null

  const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code ?? '')?.[1] ?? e.key
  return LOCAL_SHORTCUTS.find((s) => s.keys === 'Ctrl+' + digit)?.target ?? null
}
