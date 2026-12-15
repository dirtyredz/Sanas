import {
  CHAT_PINS_MAX_CHARS,
  STEERING_INSTRUCTION_MAX_CHARS,
  STEERING_TTL_MS,
  type ChatPin,
  type SteeringView,
} from '@shared/live-controls/chat'
import { steeringBlock } from '../../../assistant/live-controls/steering-prompts'
import type { SnapshotSteering } from '../suggestion/suggestion-requests'

// What currently steers suggestions in one meeting: the active instruction (the owner's latest
// chat message, bounded, for STEERING_TTL_MS unless replaced or cleared) and pinned notes. The
// revision advances on every change, expiry included, and never goes back, so a card or a
// buffered next point built under an older revision can be told apart (DECISIONS 2026-12-14).

export interface SteeringClock {
  /** Wall-clock milliseconds; `expiresAt` is shown to the owner. */
  now(): number
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(handle: unknown): void
}

export class Steering {
  private rev = 0
  private instruction: SteeringView['instruction'] = null
  private pins: ChatPin[] = []
  private pinSeq = 0
  private expiry: unknown = null

  /** `changed` runs after every revision change (set, Clear, expiry, pins) so the caller can
   *  publish the new view and cancel work built under the old one. */
  constructor(
    private readonly clock: SteeringClock,
    private readonly changed: () => void,
  ) {}

  get revision(): number {
    return this.rev
  }

  view(): SteeringView {
    return {
      revision: this.rev,
      instruction: this.instruction && { ...this.instruction },
      pins: this.pins.map((pin) => ({ ...pin })),
    }
  }

  /** What later requests receive: the active instruction and pins. */
  snapshot(): SnapshotSteering {
    return {
      revision: this.rev,
      block: steeringBlock(
        this.instruction?.text ?? null,
        this.pins.map((pin) => pin.text),
      ),
    }
  }

  /** The steering a chat message's own request runs under: the revision `set` will produce, and
   *  the pins only, since that request carries the whole message itself. */
  preview(): SnapshotSteering {
    return {
      revision: this.rev + 1,
      block: steeringBlock(
        null,
        this.pins.map((pin) => pin.text),
      ),
    }
  }

  /** The owner's message becomes the active instruction, replacing any earlier one. */
  set(text: string): number {
    const trimmed = text.trim()
    const shortened = trimmed.length > STEERING_INSTRUCTION_MAX_CHARS
    this.instruction = {
      text: shortened ? trimmed.slice(0, STEERING_INSTRUCTION_MAX_CHARS).trimEnd() : trimmed,
      shortened,
      expiresAt: this.clock.now() + STEERING_TTL_MS,
    }
    this.stopExpiry()
    this.expiry = this.clock.setTimer(() => {
      this.expiry = null
      this.instruction = null
      this.bump()
    }, STEERING_TTL_MS)
    this.bump()
    return this.rev
  }

  clear(): void {
    this.stopExpiry()
    this.instruction = null
    this.bump()
  }

  /** Throws when the note is empty or the pins would exceed CHAT_PINS_MAX_CHARS together. */
  addPin(text: string): ChatPin {
    const trimmed = text.trim()
    if (!trimmed) throw new Error('A pinned note needs some text.')
    const used = this.pins.reduce((sum, pin) => sum + pin.text.length, 0)
    if (used + trimmed.length > CHAT_PINS_MAX_CHARS)
      throw new Error(
        `Pinned notes are limited to ${CHAT_PINS_MAX_CHARS} characters together; remove one first.`,
      )
    const pin = { id: ++this.pinSeq, text: trimmed }
    this.pins.push(pin)
    this.bump()
    return { ...pin }
  }

  /** False when no pin has that id. */
  removePin(id: number): boolean {
    const before = this.pins.length
    this.pins = this.pins.filter((pin) => pin.id !== id)
    if (this.pins.length === before) return false
    this.bump()
    return true
  }

  /** A meeting ended or a new one began: nothing carries over. The revision still moves on (it
   *  never repeats), silently: the caller announces the reset itself. */
  reset(): void {
    this.stopExpiry()
    if (this.instruction || this.pins.length) this.rev++
    this.instruction = null
    this.pins = []
  }

  private stopExpiry(): void {
    if (this.expiry !== null) this.clock.clearTimer(this.expiry)
    this.expiry = null
  }

  private bump(): void {
    this.rev++
    this.changed()
  }
}
