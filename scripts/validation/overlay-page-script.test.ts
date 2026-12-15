import { describe, expect, it } from 'vitest'
import { PAGE_SCRIPT } from './overlay-page-script.mjs'

type Btn = { disabled: boolean; click: () => void }

/** Minimal page: answers a/b/c with `selected` as the current id. `onClick` may change state
 *  mid-transition (e.g. the target answer disappears). */
function setup(opts: { onPrevClick?: (s: State) => void } = {}) {
  const state = { ids: ['a', 'b', 'c'], selected: 'c' } as State
  const textarea = { readOnly: false, disabled: false, value: '', focus: () => (active = textarea) }
  let active: unknown = null
  const prev: Btn = {
    disabled: false,
    click: () => {
      if (opts.onPrevClick) opts.onPrevClick(state)
      else state.selected = state.ids[state.ids.indexOf(state.selected) - 1]
    },
  }
  const content = {
    getAttribute: () => state.selected,
    innerText: 'text',
    querySelector: () => null,
  }
  const withAttr = (b: Btn) => ({
    ...b,
    get disabled() {
      return b.disabled
    },
    getAttribute: (n: string) =>
      n === 'data-target-id' ? (state.ids[state.ids.indexOf(state.selected) - 1] ?? null) : null,
    click: b.click,
  })
  const prevEl = withAttr(prev)
  const nextEl = { disabled: false, click: () => {}, getAttribute: () => null }
  const doc = {
    body: {},
    get activeElement() {
      return active
    },
    querySelector: (s: string) =>
      ({
        '.overlay-composer textarea': textarea,
        '[aria-label="Previous answer"]': prevEl,
        '[aria-label="Next answer"]': nextEl,
        '.suggestion-content': content,
      })[s] ?? null,
    querySelectorAll: () => [],
    addEventListener: () => {},
  }
  const win: Record<string, unknown> = { innerWidth: 1, innerHeight: 1 }
  const raf = (cb: (n: number) => void) => (cb(0), 0)
  new Function(
    'window',
    'document',
    'requestAnimationFrame',
    'MutationObserver',
    'performance',
    PAGE_SCRIPT,
  )(
    win,
    doc,
    raf,
    class {
      observe() {}
    },
    { now: () => 0 },
  )
  return { win, state }
}
type State = { ids: string[]; selected: string }

const layout = async (win: Record<string, unknown>) =>
  (
    win.__steer as { layout: () => Promise<{ navigationSelectionChanged: boolean | null }> }
  ).layout()

describe('overlay navigation evidence', () => {
  it('passes when the exact destination answer becomes selected', async () => {
    const { win } = setup()
    expect((await layout(win)).navigationSelectionChanged).toBe(true)
  })
  it('does not pass when the target disappears mid-transition', async () => {
    const { win } = setup({
      onPrevClick: (s) => {
        s.ids = ['a', 'c']
        s.selected = 'c'
      },
    })
    expect((await layout(win)).navigationSelectionChanged).toBe(false)
  })
  it('does not pass when a different answer is selected', async () => {
    const { win } = setup({
      onPrevClick: (s) => {
        s.selected = 'a'
      },
    })
    expect((await layout(win)).navigationSelectionChanged).toBe(false)
  })
})
