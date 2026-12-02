import { beforeEach, describe, expect, it, vi } from 'vitest'

const os = vi.hoisted(() => ({ priority: 0, set: [] as number[] }))
vi.mock('node:os', () => ({
  constants: { priority: { PRIORITY_ABOVE_NORMAL: -7 } },
  getPriority: () => os.priority,
  setPriority: (p: number) => {
    os.set.push(p)
    os.priority = p
  },
}))

beforeEach(() => {
  vi.resetModules()
  os.priority = 0
  os.set = []
})

describe('setLivePriority', () => {
  it('raises to above normal while listening and restores the previous priority after', async () => {
    const { setLivePriority } = await import('./live-priority')
    setLivePriority(true)
    setLivePriority(true)
    expect(os.set).toEqual([-7])
    setLivePriority(false)
    setLivePriority(false)
    expect(os.set).toEqual([-7, 0])
  })

  it('leaves a process already at or above it alone', async () => {
    os.priority = -14
    const { setLivePriority } = await import('./live-priority')
    setLivePriority(true)
    setLivePriority(false)
    expect(os.set).toEqual([])
  })
})
