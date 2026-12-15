// Drives the INSTALLED Sanas overlay over CDP (127.0.0.1 only) during a real meeting and measures
// validation B (steering responsiveness), C (Clear / 120 s expiry / new meeting) and the A workflow.
// Launched by overlay-steering.ps1; stores only timings, lengths and the owner's own steer text.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect, findTarget, pause } from './cdp-client.mjs'
import { PAGE_SCRIPT } from './overlay-page-script.mjs'
import { probePinIndex } from './probe-pins.mjs'
import {
  evaluateContinuing,
  evaluateOverall,
  evaluateSteering,
  formatMarkdown,
  verdictText,
} from './steering-metrics.mjs'

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=')
    return [k, v ?? true]
  }),
)
const port = Number(args.port ?? 9333)
const outDir = String(args.out)
const steerText = String(
  args.steer ?? 'hey conversation shifting I need to be more proactive what do I say',
)
const measured = Number(args.runs ?? 3)
const say = (m) => console.log(m)

mkdirSync(outDir, { recursive: true })
let shots = 0
let page

async function shot(name) {
  const file = `${String(++shots).padStart(2, '0')}-${name}.png`
  writeFileSync(join(outDir, file), await page.screenshot())
  return file
}

/** The next AUTOMATIC suggestion (no steer is sent here): its arrival time, final text length and
 *  a screenshot, for the owner to judge relevance. Waits up to 90 s while the owner keeps talking. */
async function captureNextSuggestion(label) {
  await waitFor('window.__steer.idle()', 30_000)
  const base = (await ev('window.__steer.suggestionState()')).sig
  say(`PROMPT: Keep talking; waiting up to 90 s for the next automatic suggestion (${label}).`)
  const start = Date.now()
  const arrived = await waitFor(
    `(() => { const s = window.__steer.suggestionState(); return s.readable && s.sig !== ${JSON.stringify(base)} })()`,
    90_000,
    500,
  )
  if (!arrived) return { arrived: false }
  const arrivedMs = Date.now() - start
  await pause(4000) // let the streamed card settle before reading its length
  const length = (await ev('window.__steer.suggestionState()')).length
  return { arrived: true, ms: arrivedMs, length, screenshot: await shot(`advice-${label}`) }
}
const ev = (code) => page.evaluate(code)
async function waitFor(code, timeoutMs, stepMs = 250) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await ev(code)) return true
    await pause(stepMs)
  }
  return false
}
const chipOn = '!!document.querySelector(".steering-chip")'

async function steer() {
  if (!(await ev('window.__steer.composerEmpty()')))
    throw new Error('The overlay composer holds a draft; clear it and re-run.')
  await ev(
    'window.__steer.arm(), document.querySelector(".overlay-composer textarea").focus(), true',
  )
  await page.insertText(steerText)
  const enteredAt = Date.now()
  await page.pressEnter()
  const done = await waitFor('window.__steer.get().complete', 45_000, 100)
  const r = await ev('window.__steer.get()')
  if (r.t0 === null)
    throw new Error('Enter was not seen by the overlay (is the composer focused?).')
  return {
    enteredAt,
    pendingAckMs: r.ackAt === null ? null : r.ackAt - r.t0,
    firstSuggestionMs: r.sugAt === null ? null : r.sugAt - r.t0,
    replyOk: r.replyAt !== null,
    replyLength: r.replyLen,
    timedOut: !done,
  }
}

async function main() {
  say(`Waiting for the overlay window on 127.0.0.1:${port} ...`)
  const target = await findTarget(port, 'overlay', 90_000)
  if (!target) throw new Error('No overlay window appeared on the debug port within 90 s.')
  page = await connect(target.webSocketDebuggerUrl)
  await page.send('Page.enable')
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await ev(PAGE_SCRIPT)
  const viewport = await ev('window.innerWidth + "x" + window.innerHeight')

  say(
    'PROMPT: Start a real meeting in Sanas now (Start in the main window). Waiting up to 15 minutes for it to go live ...',
  )
  if (!(await waitFor('window.__steer.live()', 15 * 60_000, 1000)))
    throw new Error('No live meeting within 15 minutes.')
  say('Meeting is live.')
  await shot('meeting-live')

  say('PROMPT: Keep the conversation going (talk through a topic). Warm-up steering in 20 s.')
  await pause(20_000)
  const warm = await steer()
  say(`Warm-up done (not scored): first suggestion ${warm.firstSuggestionMs} ms.`)
  await shot('warmup')

  const runs = []
  const chipShown = []
  for (let i = 1; i <= measured; i++) {
    say(`PROMPT: Keep talking / shift the topic naturally. Steering run ${i}/${measured} in 20 s.`)
    await pause(20_000)
    await waitFor('window.__steer.idle()', 30_000)
    await shot(`run${i}-before`)
    const r = await steer()
    runs.push(r)
    chipShown.push(await waitFor(chipOn, 3000))
    say(
      `Run ${i}: ack ${r.pendingAckMs} ms, first suggestion ${r.firstSuggestionMs} ms, reply ${r.replyOk ? 'ok' : 'MISSING'}${r.timedOut ? ' (timed out)' : ''}`,
    )
    await shot(`run${i}-after`)
  }

  const layout = await ev('window.__steer.layout()')
  await shot('two-pane-layout')

  const advice = {}
  advice.afterSteer = await captureNextSuggestion('after-steer')

  say('Checking Clear ...')
  const clear = await clearChip()
  await shot('after-clear')
  advice.afterClear = await captureNextSuggestion('after-clear')

  let expiry = null
  if (!args['skip-expiry']) {
    say('PROMPT: Keep the meeting going; waiting up to 150 s for the 120 s steering expiry.')
    await waitFor('window.__steer.idle()', 30_000)
    const r = await steer()
    chipShown.push(await waitFor(chipOn, 3000))
    const gone = await waitFor(`(${chipOn}) === false`, 150_000, 1000)
    const elapsedMs = Date.now() - r.enteredAt
    expiry = {
      chipGone: gone,
      elapsedMs,
      staysGone: gone && (await pause(3000), !(await ev(chipOn))),
    }
    say(`Expiry: chip ${gone ? 'cleared' : 'STILL SHOWN'} after ${Math.round(elapsedMs / 1000)} s.`)
    await shot('after-expiry')
    advice.afterExpiry = await captureNextSuggestion('after-expiry')
  }

  let newMeeting = null
  if (!args['skip-new-meeting']) {
    say(
      'PROMPT: Stop the meeting in the main window, then start a new one. Waiting up to 10 minutes each.',
    )
    const stopped = await waitFor('!window.__steer.live()', 10 * 60_000, 1000)
    const restarted = stopped && (await waitFor('window.__steer.live()', 10 * 60_000, 1000))
    if (restarted) {
      await pause(3000)
      newMeeting = {
        chipAbsent: !(await ev(chipOn)),
        turnsAtStart: await ev('window.__steer.turns()'),
      }
      await shot('new-meeting')
    } else newMeeting = { chipAbsent: false, notObserved: true }
    say(`New meeting: chip ${newMeeting.chipAbsent ? 'absent' : 'NOT confirmed absent'}.`)
  }

  layout.contextAttachment = await attachContext()
  say(`Context attachment (pin a note from the chat pane): ${layout.contextAttachment}`)
  layout.compact = await compactSize()
  say(`Compact 280x230: ${JSON.stringify(layout.compact)}`)

  const steering = evaluateSteering(runs)
  const continuing = evaluateContinuing({ chipShown, clear, expiry, newMeeting })
  const overall = evaluateOverall({ steering, continuing, layout, advice })
  const result = {
    startedAt: new Date().toISOString(),
    app: args['app-version'] || undefined,
    viewport,
    steerText,
    warmup: warm,
    runs,
    chipShown,
    clear,
    expiry,
    newMeeting,
    layout,
    steering,
    continuing,
    advice,
    overall,
  }
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(result, null, 2))
  writeFileSync(join(outDir, 'results.md'), formatMarkdown(result))
  say(`RESULTS: ${join(outDir, 'results.md')}`)
  say(`Overall: ${overall.verdict}. ${verdictText(overall)}`)
  page.close()
  return overall.exitCode
}

/** Pins a note through the chat pane's Add note control, checks it appears, then removes only that pin (never an existing one).
 *  true = attached, false = the control was present but the note never appeared, null = unobserved. */
async function attachContext() {
  const note = 'validation note'
  try {
    const open = await ev('window.__steer.rect("[aria-label=\\"Add note\\"]")')
    if (!open) return null
    await page.click(open.x, open.y)
    if (!(await waitFor('!!document.querySelector(".pin-popover textarea")', 3000, 100)))
      return false
    const before = await ev('window.__steer.pinTexts()')
    await ev('document.querySelector(".pin-popover textarea").focus(), true')
    await page.insertText(note)
    await pause(300)
    const pin = await ev('window.__steer.rectByText(".pin-popover button", "Pin note")')
    if (!pin) return false
    await page.click(pin.x, pin.y)
    const attached = await waitFor(
      `(window.__steer.pinPopoverText() || '').includes(${JSON.stringify(note)})`,
      5000,
      100,
    )
    const idx = probePinIndex(before, await ev('window.__steer.pinTexts()'), note)
    if (idx !== null) {
      const remove = await ev(`window.__steer.rect('[aria-label="Remove pin ${idx + 1}"]')`)
      if (remove) await page.click(remove.x, remove.y)
    }
    await pause(500)
    const done = await ev('window.__steer.rectByText(".pin-popover button", "Done")')
    if (done) await page.click(done.x, done.y)
    return attached
  } catch {
    return null
  }
}

/** Resizes the overlay to the compact 280x230 through the app's own IPC, records panes, transcript
 *  surfaces and whether the composer, Send and Add note stay reachable, then restores 380x460. */
async function compactSize() {
  try {
    await ev('window.sanas.overlay.resize({ width: 280, height: 230 }).then(() => true)')
    await pause(1000)
    const state = await ev('window.__steer.compact()')
    await shot('compact-280x230')
    return state
  } catch {
    return null
  } finally {
    await ev('window.sanas.overlay.resize({ width: 380, height: 460 }).then(() => true)').catch(
      () => {},
    )
    await pause(500)
  }
}

async function clearChip() {
  const rect = await ev('window.__steer.rect("[aria-label=\\"Clear steering\\"]")')
  if (!rect)
    return {
      chipGone: false,
      goneMs: null,
      staysGone: false,
      reason: 'no Clear button (chip not shown)',
    }
  const start = Date.now()
  await page.click(rect.x, rect.y)
  const gone = await waitFor(`(${chipOn}) === false`, 5000, 25)
  const goneMs = Date.now() - start
  await pause(3000)
  return { chipGone: gone, goneMs, staysGone: gone && !(await ev(chipOn)) }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    say(`ERROR: ${err.message}`)
    process.exit(1)
  },
)
