import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { SuggestionView } from '../../lib/suggestions/whisper-history'
import type { OverlaySessionModel } from './OverlaySession'
import { OverlayShell } from './OverlayShell'

// Vitest has no @shared alias: load the real module by path.
vi.mock(
  '@shared/suggestion/suggestion-label',
  () => import('../../../../shared/suggestion/suggestion-label'),
)

vi.mock(
  '@shared/meeting/meeting-context',
  () => import('../../../../shared/meeting/meeting-context'),
)
const noop = (): void => {}
const answer: SuggestionView = {
  suggestionId: 1,
  meetingId: 7,
  trigger: 'ambient',
  purpose: 'answer',
  text: '**Ship the pilot after the audit-log check passes.**\nThen confirm the date.',
  streaming: false,
  error: null,
  finishedAt: 1,
}

function session(over: Partial<OverlaySessionModel> = {}): OverlaySessionModel {
  return {
    meeting: {
      meetingId: 7,
      status: 'live',
      captureWarning: 'No system audio detected — voices heard by the mic will be labeled Me.',
    },
    meetingId: 7,
    active: true,

    settings: {
      overlayOpacity: 0.9,
      changeOpacity: noop,
      answerRatio: 0.46,
      setAnswerRatio: noop,
      persistAnswerRatio: noop,
    },
    windowState: {
      ghost: false,
      shortcuts: { overlay: 'Ctrl+Shift+Space', capture: '', compose: '' },
    },
    navigation: {
      popover: null,
      close: noop,
      trigger: (name: string) => ({
        'aria-haspopup': 'dialog',
        'aria-controls': 'ov-' + name,
        'aria-expanded': false,
        onClick: noop,
      }),
    },
    suggestions: {
      items: [answer],
      selected: answer,
      selectedIndex: 0,
      latest: answer,
      hasNewAnswer: false,
      requestedInFlight: false,
      earlierContext: false,
      select: noop,
      scrollRef: { current: null },
      onScroll: noop,
    },
    manual: { pending: false, notice: '', request: async () => {}, answerNow: async () => {} },
    composer: {
      meetingId: 7,
      state: { draft: 'What should we verify?', pending: false, error: '' },
      screen: {
        state: { meetingId: 7, draft: null, attaching: false, error: '' },
        attach: async () => {},
        remove: async () => {},
        cleared: noop,
      },
      busy: false,
      canSend: true,
      edit: noop,
      submit: async () => {},
      inputRef: { current: null },
    },
    capture: { notice: null, capturing: false },
    answerEveryQuestion: { meetingId: 7, enabled: false, error: '', set: noop },
    ...over,
  } as OverlaySessionModel
}

const render = (over?: Partial<OverlaySessionModel>) =>
  renderToStaticMarkup(<OverlayShell session={session(over)} />)
describe('permanent split', () => {
  it('keeps both panes and divider visible with no transcript or rail', () => {
    const html = render()
    expect(html.match(/<section /g)).toHaveLength(2)
    expect(html).toMatch(
      /aria-label="Suggestions".*Ship the pilot.*role="separator".*aria-label="Agent chat".*What should we verify/,
    )
    expect(html).not.toMatch(/transcript|tablist|tabpanel|inert|steering-chip/i)
    for (const label of [
      'Previous answer',
      'Next answer',
      'Answer now',
      'Ask audience',
      'Grab',
      'Meeting context',
      'Send',
      'Meeting warnings',
      'No system audio detected',
    ])
      expect(html).toContain(label)
  })
  it('offers both screen actions without replacing either pane', () => {
    const html = render({ navigation: { ...session().navigation, popover: 'capture' } })
    expect(html).toMatch(/aria-label="Chat tools".*aria-label="Meeting context"/)
    expect(html).toContain('Attach screen')
    expect(html).toContain('Capture screen')
    expect(html).toContain('What should we verify?')
  })
  it('keeps capture progress in the header', () => {
    const html = render({
      capture: { notice: { text: 'Capturing display', failed: false }, capturing: true },
    })
    expect(html.slice(0, html.indexOf('</header>'))).toContain('Capturing display')
  })
  it('shows all local shortcuts without the retired bindings', () => {
    const html = render({ navigation: { ...session().navigation, popover: 'preferences' } })
    expect(html).toContain('Focus Suggestions')
    expect(html).toContain('Focus Agent chat')
    expect(html).not.toMatch(/Ctrl\+[45]|Transcript/)
  })
  it('idle offers Open Sanas instead of meeting actions', () => {
    const html = render({
      meeting: { meetingId: null, status: 'idle' },
      meetingId: null,
      active: false,
      suggestions: { ...session().suggestions, items: [], selected: null, latest: null },
    })
    expect(html).toContain('Start a meeting in Sanas.')
    expect(html).toContain('Open Sanas')
    expect(html).toMatch(/class="[^"]*answer-now[^"]*"[^>]*disabled=""/)
  })

  it('a meeting error keeps an Open Sanas action in status', () => {
    const html = render({
      meeting: {
        meetingId: 7,
        status: 'error',
        error: 'Deepgram rejected the key. Check Settings.',
      },
    })
    const status = html.slice(0, html.indexOf('overlay-main'))
    expect(status).toContain('Deepgram rejected the key')
    expect(status).toContain('Open Sanas')
  })
})

it('keeps Answer now enabled during a requested stream so main can reselect its existing card', () => {
  const model = session()
  model.suggestions.requestedInFlight = true
  const html = renderToStaticMarkup(<OverlayShell session={model} />)
  const button = html.match(/<button[^>]*class="[^"]*answer-now[^>]*>/)?.[0]
  expect(button).toBeDefined()
  expect(button).not.toContain('disabled')
})
