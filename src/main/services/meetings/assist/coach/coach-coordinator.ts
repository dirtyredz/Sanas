import { acceptAmbient } from '../suggestion/ambient-overlap'
import { CoachPolicy } from '../../../assistant/coach/coach-policy'
import { COACH_QUESTION_MS, latestQuestion } from '../../../turns/latest-question'
import type { CompletedTurn, IdentityRole, TurnFinal } from '../../../turns/types'
import type { SuggestionHandle, SuggestionRunner } from '../suggestion/suggestion-runner'
import {
  assistReady,
  coachExchange,
  coachRequest,
  steeringRevision,
  type AssistSettings,
  type AssistSnapshot,
  type EvidenceHandle,
} from '../suggestion/suggestion-requests'

// Next-point coaching while the user talks: feeds the user's speech to the coach policy
// (../../../assistant/coach), owns its one timer and the buffered next-point run. It yields to
// every answer (a pending candidate, a requested answer) and never decides anything about
// them; the live-assistance coordinator injects what it needs through CoachHost.

export interface CoachHost {
  now(): number
  settings(): AssistSettings
  snapshot(): AssistSnapshot | null
  runner: Pick<SuggestionRunner, 'canStart' | 'start'>
  /** The meeting is live (started and not halted). */
  active(): boolean
  /** The invalidation epoch: work started under an older one is dropped. */
  epoch(): number
  /** Runs an entry point so an escaping throw is logged, never fatal. */
  guard(fn: () => void): void
  /** An automatic answer candidate is queued, classifying or waiting: next points yield. */
  candidatePending(): boolean
  /** The latest substantial other-speaker turn the next point anchors on. */
  lastQuestion(): CompletedTurn | null
  /** Replaces the coach timer; the host drops it on any invalidation. */
  schedule(ms: number, fn: () => void): void
  unschedule(): void
  /** A next point ended: a candidate waiting for the lane may go next. */
  runEnded(): void
  /** Past-meeting evidence for a next point's own text (10 ms), or null when none is searched. */
  retrieve?(text: string): EvidenceHandle | null
}

export class CoachCoordinator {
  private readonly policy = new CoachPolicy()
  private boundary = 0
  private run: SuggestionHandle | null = null
  /** The next point waiting on past-meeting evidence: one at a time, cancelled with the run. */
  private pending: EvidenceHandle | null = null

  constructor(private readonly host: CoachHost) {}

  /** A meeting started or resumed: cooldowns start over. */
  reset(): void {
    this.policy.reset()
  }

  /** The user spoke a final (the policy ignores speech before the last context change). */
  userFinal(f: TurnFinal, now: number): void {
    if (f.tStartMs >= this.boundary) this.policy.userFinal(f, now)
  }

  /** Another voice took the floor, or we cannot tell. */
  otherFinal(): void {
    this.policy.endEpisode()
    this.cancel()
  }

  userTurnCompleted(startMs: number, now: number): void {
    if (startMs >= this.boundary) this.policy.userTurnCompleted(now)
  }

  /** Speech activity: `role` is the channel's identity in stereo and 'unknown' in mono. */
  activity(role: IdentityRole, atMs: number, now: number): void {
    if (role === 'user' && atMs >= this.boundary) this.policy.userActivity(now)
    else if (role === 'other') this.cancel()
    else this.policy.ambiguousActivity(now)
    this.scheduleTimer(now)
  }

  /** Assistance settings were saved. Disabling coaching cancels it at once. */
  settingsChanged(): void {
    if (!this.host.settings().coachWhileTalking) this.stop()
    else if (this.host.active()) this.evaluate(this.host.now())
  }

  /** Meeting context changed (or a new meeting began): a buffered next point built on the old
   *  context is cancelled and coaching restarts from `atMs`. Started answers are untouched. */
  contextChanged(atMs: number): void {
    this.cancel()
    this.host.unschedule()
    this.policy.reset()
    this.boundary = atMs
  }

  /** An invalidation: the episode in progress is over (the host clears the timer). */
  invalidated(): void {
    this.cancel()
    this.policy.resetEpisode()
  }

  cancel(): void {
    const run = this.run
    const pending = this.pending
    this.run = null
    this.pending = null
    run?.cancel()
    pending?.cancel()
  }

  /** The own text a next point started now would search past meetings with; null when
   *  coaching is off or the user has said nothing yet. */
  retrievalText(now: number): string | null {
    const excerpt = this.policy.excerpt()
    if (!excerpt || !this.host.settings().coachWhileTalking) return null
    return coachExchange({
      excerpt,
      question: latestQuestion(this.host.lastQuestion(), [], now, COACH_QUESTION_MS),
    })
  }

  evaluate(now: number): void {
    const s = this.host.settings()
    if (!this.host.active() || !s.coachWhileTalking) {
      this.host.unschedule()
      return
    }
    this.scheduleTimer(now)
    if (this.run || this.pending || this.host.candidatePending()) return
    if (!this.laneFree()) return
    if (!assistReady(s)) return
    const reason = this.policy.decide(now, true)
    if (!reason) return
    const snap = this.host.snapshot()
    if (!snap) return
    this.policy.attempted(now) // the cooldown runs from dispatch, failures included
    const epoch = this.host.epoch()
    const input = {
      excerpt: this.policy.excerpt(),
      reason,
      question: latestQuestion(this.host.lastQuestion(), [], now, COACH_QUESTION_MS),
    }
    const pending = this.host.retrieve?.(coachExchange(input)) ?? null
    if (!pending) {
      this.start(snap, s, input, epoch, '')
      return
    }
    this.pending = pending
    void pending.ready.then((evidence) =>
      this.host.guard(() => {
        if (this.pending !== pending) return
        this.pending = null
        const current = this.host.snapshot()
        if (
          epoch !== this.host.epoch() ||
          !this.host.active() ||
          !this.host.settings().coachWhileTalking ||
          this.host.candidatePending() ||
          !this.laneFree() ||
          current?.contextRevision !== snap.contextRevision ||
          steeringRevision(current) !== steeringRevision(snap)
        )
          return
        this.start(snap, s, input, epoch, evidence)
      }),
    )
  }

  private laneFree(): boolean {
    return this.host.runner.canStart('hotkey') && this.host.runner.canStart('ambient')
  }

  private start(
    snap: AssistSnapshot,
    s: AssistSettings,
    input: Parameters<typeof coachRequest>[2],
    epoch: number,
    evidence: string,
  ): void {
    const runner = this.host.runner
    let handle: SuggestionHandle | null = null
    // the runner has already discarded the no-op; this is the "still current?" check
    const accept = (text: string): boolean => {
      if (epoch !== this.host.epoch() || this.run !== handle || this.host.candidatePending())
        return false
      const current = this.host.snapshot()
      return (
        !!current &&
        current.contextRevision === snap.contextRevision &&
        steeringRevision(current) === steeringRevision(snap) &&
        acceptAmbient(current, text, true) === true
      )
    }
    handle = runner.start(coachRequest(snap, s, input, accept, evidence))
    if (!handle) return
    const mine = handle
    this.run = mine
    void mine.done.then(() =>
      this.host.guard(() => {
        if (this.run === mine) this.run = null
        this.host.runEnded()
      }),
    )
  }

  private stop(): void {
    this.cancel()
    this.host.unschedule()
    this.policy.resetEpisode()
  }

  private scheduleTimer(now: number): void {
    const s = this.host.settings()
    const at = s.coachWhileTalking ? this.policy.nextCheckAt(now) : null
    if (at === null) {
      this.host.unschedule()
      return
    }
    this.host.schedule(Math.max(0, at - now), () => this.evaluate(this.host.now()))
  }
}
