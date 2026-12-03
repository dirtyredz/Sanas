import { constants, getPriority, setPriority } from 'node:os'

// While a meeting is listening, the main process (and so the past-meeting worker thread) runs
// at above-normal priority. On a hybrid Intel CPU, Windows puts a normal-priority thread that
// wakes after ~50 ms idle on a slow core: the worker's evidence query then takes 3-4x as long
// (853: ~2.5 ms to ~10 ms) and misses its 10 ms budget. Above-normal keeps it on a fast core
// (docs/DECISIONS.md, 2026-12-02 past-meeting miss path). Restored when the meeting stops
// listening; a refusal from the OS leaves the priority as it was.

let restore: number | null = null

export function setLivePriority(listening: boolean): void {
  try {
    if (listening && restore === null) {
      const before = getPriority()
      if (before <= constants.priority.PRIORITY_ABOVE_NORMAL) return // already as high
      setPriority(constants.priority.PRIORITY_ABOVE_NORMAL)
      restore = before
    } else if (!listening && restore !== null) {
      setPriority(restore)
      restore = null
    }
  } catch (e) {
    console.warn('[sanas] could not change the process priority:', e)
  }
}
