import { describe, expect, it, vi } from 'vitest'
import { STEERING_TTL_MS } from '@shared/live-controls/chat'
import { Steering } from './steering'

function fakeClock(): {
  now(): number
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(handle: unknown): void
  advance(ms: number): void
} {
  let t = 1_000
  let timers: { at: number; fn: () => void }[] = []
  return {
    now: () => t,
    setTimer: (fn, ms) => {
      const timer = { at: t + ms, fn }
      timers.push(timer)
      return timer
    },
    clearTimer: (handle) => {
      timers = timers.filter((timer) => timer !== handle)
    },
    advance(ms) {
      t += ms
      const due = timers.filter((timer) => timer.at <= t)
      timers = timers.filter((timer) => timer.at > t)
      for (const timer of due) timer.fn()
    },
  }
}

describe('Steering', () => {
  it('an instruction steers for 120 s of elapsed time, then expires with a new revision', () => {
    const clock = fakeClock()
    const changed = vi.fn()
    const steering = new Steering(clock, changed)
    expect(steering.set('  be brief  ')).toBe(1)
    expect(steering.view().instruction).toEqual({
      text: 'be brief',
      shortened: false,
      expiresAt: 1_000 + STEERING_TTL_MS,
    })
    expect(steering.snapshot().block).toContain('be brief')
    clock.advance(STEERING_TTL_MS - 1)
    expect(steering.view().instruction).not.toBeNull()
    clock.advance(1)
    expect(steering.view()).toEqual({ revision: 2, instruction: null, pins: [] })
    expect(steering.snapshot()).toEqual({ revision: 2, block: '' })
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('a new instruction replaces the old one and restarts the expiry', () => {
    const clock = fakeClock()
    const steering = new Steering(clock, () => {})
    steering.set('first')
    clock.advance(100_000)
    steering.set('second')
    clock.advance(30_000) // the first one's expiry has passed: it must not clear the second
    expect(steering.view().instruction?.text).toBe('second')
    expect(steering.snapshot().block).not.toContain('first')
    clock.advance(90_000)
    expect(steering.view().instruction).toBeNull()
  })

  it('bounds the instruction to 600 characters and says it was shortened', () => {
    const steering = new Steering(fakeClock(), () => {})
    steering.set('x'.repeat(700))
    expect(steering.view().instruction).toMatchObject({ shortened: true })
    expect(steering.view().instruction?.text).toHaveLength(600)
  })

  it('Clear removes the instruction now, advances the revision and keeps pins', () => {
    const clock = fakeClock()
    const changed = vi.fn()
    const steering = new Steering(clock, changed)
    steering.addPin('client is Acme')
    steering.set('push the pilot')
    steering.clear()
    expect(steering.view()).toMatchObject({ revision: 3, instruction: null })
    expect(steering.snapshot().block).toContain('client is Acme')
    expect(steering.snapshot().block).not.toContain('push the pilot')
    clock.advance(STEERING_TTL_MS) // no stale expiry fires later
    expect(steering.revision).toBe(3)
    expect(changed).toHaveBeenCalledTimes(3)
  })

  it('pins are bounded together, removable, and each change advances the revision', () => {
    const steering = new Steering(fakeClock(), () => {})
    const a = steering.addPin('a'.repeat(1500))
    expect(() => steering.addPin('b'.repeat(501))).toThrow(/2000 characters/)
    expect(() => steering.addPin('   ')).toThrow()
    steering.addPin('b'.repeat(500))
    expect(steering.revision).toBe(2)
    expect(steering.removePin(a.id)).toBe(true)
    expect(steering.removePin(a.id)).toBe(false)
    expect(steering.view()).toMatchObject({ revision: 3, pins: [{ text: 'b'.repeat(500) }] })
  })

  it('preview predicts the revision a set produces and carries pins only', () => {
    const steering = new Steering(fakeClock(), () => {})
    steering.addPin('pinned fact')
    steering.set('old direction')
    const preview = steering.preview()
    expect(preview.block).toContain('pinned fact')
    expect(preview.block).not.toContain('old direction')
    expect(steering.set('new direction')).toBe(preview.revision)
  })

  it('reset drops everything silently and never reuses a revision', () => {
    const clock = fakeClock()
    const changed = vi.fn()
    const steering = new Steering(clock, changed)
    steering.set('x')
    steering.addPin('y')
    changed.mockClear()
    steering.reset()
    expect(steering.view()).toEqual({ revision: 3, instruction: null, pins: [] })
    clock.advance(STEERING_TTL_MS)
    expect(changed).not.toHaveBeenCalled()
  })
})
