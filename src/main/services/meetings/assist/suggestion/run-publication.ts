import { couldBeNoSuggestion } from '@shared/live-controls/readable-suggestion'

// What one suggestion run has made visible so far, and what it is still holding back. Owned
// per run by SuggestionRunner (which keeps lane, deadline and persistence).
//
// Text stays hidden while eligibility is undecided:
//   - an ambient headline may need comparison with recent speech;
//   - a streamed answer that may decline (`allowNoop`) stays hidden until its text visibly
//     cannot be the no-op `<none>`;
//   - an unpublished speculation shows nothing at all until `publish()`.
// `decision` settles when a speculation is promoted (true) or discarded / out of time
// (false); an ordinary run is born published and never waits on it.

export class RunPublication {
  private _shown = false
  private _published: boolean
  private _ended = false
  private held = ''
  private suppressed = false
  private decide: (promoted: boolean) => void = () => undefined
  /** Resolves true when promoted, false when discarded or past its deadline. */
  readonly decision = new Promise<boolean>((resolve) => (this.decide = resolve))

  constructor(
    published: boolean,
    private allowNoop: boolean | undefined,
    private show: { start(): void; delta(text: string): void },
    private accept?: (text: string, complete: boolean) => boolean | 'hold',
  ) {
    this._published = published
  }

  /** Whether the start event (and any held text) has been emitted. */
  get shown(): boolean {
    return this._shown
  }

  get published(): boolean {
    return this._published
  }

  get rejected(): boolean {
    return this.suppressed
  }

  acceptFinal(text: string): boolean {
    return this._shown || (!this.suppressed && (this.accept?.(text, true) ?? true) === true)
  }

  /** Shows the held text once published and it cannot still be the no-op. */
  reveal(): void {
    if (
      this._shown ||
      this.suppressed ||
      !this._published ||
      (this.allowNoop && couldBeNoSuggestion(this.held))
    )
      return
    const decision = this.accept?.(this.held, false) ?? true
    if (decision === 'hold') return
    if (!decision) {
      this.suppressed = true
      return
    }
    this._shown = true
    this.show.start()
    if (this.held) this.show.delta(this.held)
  }

  /** The run has its final answer: emits the start event if nothing was shown yet (a buffered
   *  run, or a short answer still being held) without replaying held deltas, because `done`
   *  carries the whole text. The one other way `shown` becomes true besides `reveal()`. */
  complete(): void {
    if (this._shown) return
    this._shown = true
    this.show.start()
  }

  /** Streamed provider text: passed straight through once shown, otherwise held. */
  push(delta: string): void {
    if (this.suppressed) return
    if (this._shown) return this.show.delta(delta)
    this.held += delta
    this.reveal()
  }

  /** Marks the run published and releases the provider call waiting on `decision`. False
   *  when the run already ended unpublished. The caller reveals once it has recorded it. */
  publish(): boolean {
    if (this._ended) return false
    this._published = true
    this.decide(true)
    return true
  }

  /** The speculation is discarded, cancelled or past its deadline. */
  reject(): void {
    this.decide(false)
  }

  /** The run has settled; a late promotion has nothing left to publish. */
  end(): void {
    this._ended = true
  }
}
