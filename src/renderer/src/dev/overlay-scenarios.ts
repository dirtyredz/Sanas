import type { SuggestionEvent } from '@shared/types'
import { mockDriver } from './mock-api'
import { setMockCaptureStatus } from './mock-screen-capture'

// Deterministic overlay preview states: open overlay.html?scenario=<name> under
// `npm run dev:web`. Each scenario sets the meeting, answers and capture
// status directly — no timers — so screenshots and reviews see the same overlay every time.

const MEETING = 99

const ANSWER =
  '**Which part of the rollout feels riskiest for your team right now?**\nGive them room to explain what’s holding up approval.'
const CODE_ANSWER =
  '**Guard `user` before `load()` reads it.**\n```ts\n' +
  Array.from(
    { length: 24 },
    (_, i) => `const step${i} = await check(user?.id, ${i}) // verify`,
  ).join('\n') +
  '\n```\nRe-run the failing test after the guard.'
const DETAIL =
  '**`user` is undefined when `load()` runs before login**\n\nThe visible error is `TypeError` at `app.ts:42`.\n\n' +
  'Likely cause (inferred): `load()` runs before the session resolves.\n\n```ts\nconst id = user?.id\nif (!id) return\n```\n\n' +
  'Verify: reload and confirm the console is clean.'
const WARNING =
  'No system audio detected — voices heard by the mic will be labeled Me. Check which speaker your call app plays to.'

let seq = 500

function answer(text: string, over: Partial<SuggestionEvent> = {}, streaming = false): void {
  const id = ++seq
  const base = {
    suggestionId: id,
    meetingId: MEETING,
    trigger: 'ambient' as const,
    purpose: 'answer' as const,
    groundingContextId: 1,
    ...over,
  }
  mockDriver.suggestion({ ...base, kind: 'start', text: '' })
  mockDriver.suggestion(
    streaming
      ? { ...base, kind: 'delta', text: text.slice(0, 40) }
      : { ...base, kind: 'done', text, storedSuggestionId: id },
  )
}

/** Starts the fixed meeting; resolves once the overlay has rendered it, so answers that follow
 *  are not dropped as belonging to no meeting. */
async function live(status: 'live' | 'paused' | 'error' = 'live', extra = {}): Promise<void> {
  mockDriver.reset(MEETING)
  mockDriver.meeting({ meetingId: MEETING, status, ...extra })
  // the overlay clears its history for a new meeting once it renders it
  await new Promise((resolve) => setTimeout(resolve, 150))
}

async function click(selector: string) {
  const button = document.querySelector<HTMLButtonElement>(selector)
  if (!button || button.disabled) throw Error('Unavailable preview control ' + selector)
  button.click()
  await new Promise(requestAnimationFrame)
}
async function previewImage() {
  await live()
  answer(ANSWER)
  await click('[aria-label="Attach image"]')
  await click('#ov-image .ov-btn--primary')
  const deadline = performance.now() + 2000
  while (!document.querySelector('.composer-attachment')) {
    if (performance.now() > deadline) throw Error('Preview image did not attach')
    await new Promise(requestAnimationFrame)
  }
}
async function previewWindows() {
  await live()
  answer(ANSWER)
  await click('.grab')
  await click('[aria-controls="ov-windows"]')
}

const SCENARIOS: Record<string, () => void | Promise<void>> = {
  idle: () => {},
  listening: () => live(),
  answer: async () => {
    await live()
    answer(ANSWER)
  },
  history: async () => {
    await live()
    answer('**Offer the printed fallback.**')
    answer('**Two weeks of training per clinic.**')
    answer(ANSWER, { trigger: 'hotkey' })
  },
  'chat-active': async () => {
    await live()
    answer(ANSWER)
    await mockDriver.api.overlay.activateComposer()
  },
  'image-warning': async () => {
    await live()
    answer(ANSWER)
    await click('[aria-label="Attach image"]')
  },
  'image-attached': previewImage,
  'image-expired': async () => {
    await previewImage()
    const api = mockDriver.api.chat
    const send = api.send
    api.send = async (request) => {
      api.send = send
      if (request.attachmentToken)
        await mockDriver.api.screenCapture.discard(MEETING, request.attachmentToken)
      return send(request)
    }
    await click('.composer-send')
  },
  'window-list': previewWindows,
  'window-gone': async () => {
    await previewWindows()
    const api = mockDriver.api.screenCapture
    const attach = api.attachWindow
    api.attachWindow = (id) => {
      api.attachWindow = attach
      return attach(id, 'gone')
    }
    await click('.grab-choice')
  },
  'capture-picker': async () => {
    await live()
    answer(ANSWER)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '3', ctrlKey: true }))
  },
  'compact-warning': async () => {
    await live('live', {
      captureWarning: WARNING,
      automaticAnswerWarning: 'Automatic answers are paused.',
    })
    answer(ANSWER)
  },
  code: async () => {
    await live()
    answer(CODE_ANSWER, { trigger: 'hotkey' })
  },
  streaming: async () => {
    await live()
    answer(ANSWER, { trigger: 'hotkey' }, true)
  },
  detail: async () => {
    await live()
    answer(DETAIL, { trigger: 'hotkey', manualKind: 'capture' })
  },
  warning: async () => {
    await live('live', { captureWarning: WARNING })
    answer(ANSWER)
  },
  paused: async () => {
    await live('paused')
  },
  error: () =>
    live('error', {
      error: 'Deepgram rejected the API key. Check Settings → API keys, then resume the meeting.',
    }),
  capturing: async () => {
    await live()
    setMockCaptureStatus({ meetingId: MEETING, phase: 'capturing', message: 'Capturing…' })
  },
  'capture-failed': async () => {
    await live()
    setMockCaptureStatus({
      meetingId: MEETING,
      phase: 'failed',
      message: 'The capture came back empty (a locked or protected screen). Try again.',
    })
  },
  rejected: async () => {
    await live()
    answer(ANSWER)
    mockDriver.api.assist.request = async () => ({
      accepted: false,
      reason: 'busy',
      message: 'Another requested answer is still streaming. Your question is kept.',
    })
  },
}

export const SCENARIO_NAMES = Object.keys(SCENARIOS)

export async function applyScenario(name: string): Promise<void> {
  const scenario = SCENARIOS[name]
  if (!scenario) {
    console.warn(`[sanas] unknown overlay scenario "${name}"; try: ${SCENARIO_NAMES.join(', ')}`)
    return
  }
  await scenario()
  console.info(`[sanas] overlay scenario: ${name}`)
}
