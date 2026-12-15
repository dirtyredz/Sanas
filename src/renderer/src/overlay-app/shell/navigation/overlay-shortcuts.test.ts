import { expect, it } from 'vitest'
import { LOCAL_SHORTCUTS } from '../../../lib/overlay-shortcuts'
import { overlayShortcut, type ShortcutKey } from './overlay-shortcuts'

const key = (over: Partial<ShortcutKey>): ShortcutKey => ({
  key: '',
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over,
})

it('keeps Ctrl+4 and Ctrl+5 free and handles numpad focus', () => {
  expect(
    Array.from('1234567', (digit) => overlayShortcut(key({ key: digit, ctrlKey: true }))),
  ).toEqual(['suggestions', 'chat', 'capture', null, null, 'context', null])
  expect(overlayShortcut(key({ key: 'End', code: 'Numpad1', ctrlKey: true }))).toBe('suggestions')
})
it('opens preferences with Ctrl+, and handles a bare Escape', () => {
  expect(overlayShortcut(key({ key: ',', ctrlKey: true }))).toEqual('preferences')
  expect(overlayShortcut(key({ key: 'Escape' }))).toEqual('escape')
  expect(overlayShortcut(key({ key: 'Escape', shiftKey: true }))).toBeNull()
})

it('suppresses every chord during IME composition', () => {
  expect(overlayShortcut(key({ key: '2', ctrlKey: true, isComposing: true }))).toBeNull()
  expect(overlayShortcut(key({ key: 'Escape', isComposing: true }))).toBeNull()
  expect(overlayShortcut(key({ key: 'Process', ctrlKey: true }))).toBeNull()
})

it('never claims typing, clipboard keys, arrows or other modifier combinations', () => {
  for (const k of ['a', '1', 'ArrowDown', 'Enter', ','])
    expect(overlayShortcut(key({ key: k }))).toBeNull()
  for (const k of ['c', 'v', 'x', 'a', 'z', 'ArrowLeft', 'Home'])
    expect(overlayShortcut(key({ key: k, ctrlKey: true }))).toBeNull()
  // the global defaults use Ctrl+Shift / Ctrl+Alt: never local
  expect(
    overlayShortcut(key({ key: '1', code: 'Digit1', ctrlKey: true, shiftKey: true })),
  ).toBeNull()
  expect(overlayShortcut(key({ key: '1', code: 'Digit1', ctrlKey: true, altKey: true }))).toBeNull()
  expect(overlayShortcut(key({ key: '1', code: 'Digit1', metaKey: true }))).toBeNull()
})

it('documents every local shortcut', () => {
  expect(LOCAL_SHORTCUTS.map((s) => s.keys)).toEqual([
    'Ctrl+1',
    'Ctrl+2',
    'Ctrl+3',

    'Ctrl+6',
    'Ctrl+,',
    'Esc',
  ])
})
