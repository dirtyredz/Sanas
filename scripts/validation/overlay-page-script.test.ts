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

/** A page whose selected answer the test drives; `step` re-renders and runs the probe's frame
 *  check at a given renderer time. */
function steeringPage() {
  let now = 0
  const view = { id: '5', label: 'Whisper', text: 'an older automatic answer text' }
  const textarea = { readOnly: false, disabled: false, value: '' }
  let keydown: (e: unknown) => void = () => {}
  let mutated: () => void = () => {}
  const content = {
    getAttribute: (n: string) => (n === 'data-answer-id' ? view.id : null),
    get innerText() {
      return view.text
    },
    querySelector: (s: string) =>
      s.includes('.suggestion-label') ? { textContent: view.label } : null,
  }
  const doc = {
    body: {},
    querySelector: (s: string) =>
      ({ '.overlay-composer textarea': textarea, '.suggestion-content': content })[s] ?? null,
    querySelectorAll: (s: string) => (s.includes('data-answer-id') ? [content] : []),
    addEventListener: (_: string, fn: (e: unknown) => void) => (keydown = fn),
  }
  const win: Record<string, unknown> = {}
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
    (cb: (n: number) => void) => (cb(now), 0),
    class {
      constructor(cb: () => void) {
        mutated = cb
      }
      observe() {}
    },
    { now: () => now },
  )
  const steer = win.__steer as {
    arm: () => void
    get: () => { t0: number | null; sugAt: number | null; answerId: number | null }
  }
  return {
    steer,
    enter: (at: number) => ((now = at), keydown({ key: 'Enter', target: textarea })),
    step: (at: number, next: Partial<typeof view>) => {
      now = at
      Object.assign(view, next)
      mutated()
    },
  }
}

describe('steering timing is tied to the Enter’s own answer id', () => {
  it('ignores a concurrent automatic arrival and an unreadable start, then times its own answer', () => {
    const p = steeringPage()
    p.steer.arm()
    p.enter(100)
    p.step(300, { id: '6', label: 'Whisper', text: 'a new automatic whisper arriving now' })
    expect(p.steer.get().sugAt).toBeNull()
    p.step(500, { id: '7', label: 'Typed answer', text: 'Say' })
    expect(p.steer.get()).toMatchObject({ sugAt: null, answerId: 7 })
    p.step(700, { id: '8', label: 'Typed answer', text: 'a different requested answer here' })
    expect(p.steer.get().sugAt).toBeNull()
    p.step(900, { id: '7', label: 'Typed answer', text: 'Say we can move the rollout up a week' })
    expect(p.steer.get()).toMatchObject({ t0: 100, sugAt: 900, answerId: 7 })
  })
  it('an answer that existed before arming never counts', () => {
    const p = steeringPage()
    p.step(0, { id: '9', label: 'Typed answer', text: 'an earlier typed answer, long enough' })
    p.steer.arm()
    p.enter(100)
    p.step(400, { text: 'an earlier typed answer, long enough, now edited' })
    expect(p.steer.get()).toMatchObject({ sugAt: null, answerId: null })
  })
})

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
