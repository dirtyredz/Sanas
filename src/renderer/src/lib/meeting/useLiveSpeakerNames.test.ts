import { expect, it, vi } from 'vitest'
import { liveSpeakerNames, loadSpeakerNames, nameableSpeakers } from './useLiveSpeakerNames'
import { speakerDisplay } from '../format/speaker-label'

const flush = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

it('reads the live meeting names and labels its lines with them', async () => {
  const setKnown = vi.fn()
  loadSpeakerNames(83, async () => [{ speaker: 1, name: 'Brandon' }], setKnown)
  await flush()
  const known = setKnown.mock.lastCall![0]
  const names = liveSpeakerNames(known, 83)
  expect(speakerDisplay(1, false, names)).toBe('Brandon')
  expect(speakerDisplay(2, false, names)).toBe('S3')
  // names never carry over to the next meeting
  expect(liveSpeakerNames(known, 84).size).toBe(0)
  expect(liveSpeakerNames(known, null).size).toBe(0)
})

it('discards a late reply after the meeting changed, and skips reads with no meeting', async () => {
  let resolve!: (rows: { speaker: number; name: string }[]) => void
  const setKnown = vi.fn()
  const read = vi.fn(() => new Promise<{ speaker: number; name: string }[]>((d) => (resolve = d)))
  expect(loadSpeakerNames(null, read, setKnown)).toBeUndefined()
  expect(read).not.toHaveBeenCalled()
  loadSpeakerNames(83, read, setKnown)?.()
  resolve([{ speaker: 0, name: 'Robin' }])
  await flush()
  expect(setKnown).not.toHaveBeenCalled()
})

it('offers only heard other speakers for naming, never the owner', () => {
  const lines = [
    { speaker: 2, isUser: false },
    { speaker: -1, isUser: true }, // stereo mic channel
    { speaker: 0, isUser: false },
    { speaker: 2, isUser: false },
    { speaker: 1, isUser: true },
  ]
  expect(nameableSpeakers(lines)).toEqual([0, 2])
  // mono: main's confirmed pins decide who is the owner, not the line's stale flag
  const pinned = { identityNeedsConfirmation: false, selectedSpeakerIds: [0] }
  expect(nameableSpeakers(lines, pinned)).toEqual([1, 2])
})

it("mono reconnect: the owner's new voice is hidden until re-pinned, then stays excluded", () => {
  // old pin 0; after the reset the owner speaks as new id 3, others as 4 and 5
  const lines = [
    { speaker: 0, isUser: true },
    { speaker: 3, isUser: false },
    { speaker: 4, isUser: false },
    { speaker: 5, isUser: false },
  ]
  const reconnected = { identityNeedsConfirmation: true, selectedSpeakerIds: [0] }
  expect(nameableSpeakers(lines, reconnected)).toEqual([])
  const repinned = { identityNeedsConfirmation: false, selectedSpeakerIds: [0, 3] }
  expect(nameableSpeakers(lines, repinned)).toEqual([4, 5])
})
