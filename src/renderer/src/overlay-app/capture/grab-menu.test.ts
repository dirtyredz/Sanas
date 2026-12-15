import { it, expect, vi } from 'vitest'
import { otherDisplays, windowChoices } from './grab-menu'
import { acquire } from './useCaptureDraft'
it('offers only additional displays, and uses the default only for Whole screen', () => {
  const first = { id: 1, isDefault: true, label: 'Default' }
  const side = { id: 0, isDefault: false, label: 'Side' }
  expect(otherDisplays([first])).toEqual([])
  const choices = otherDisplays([first, side])
  expect(choices.map((c) => c.label)).toEqual(['Side'])
  const attach = vi.fn()
  const api = { attach } as unknown as Window['sanas']['screenCapture']
  acquire(api, 7, { source: 'screen' })
  acquire(api, 7, choices[0].choice)
  expect(attach.mock.calls).toEqual([[7], [7, 0]])
})
it('uses current tokens even with duplicate window titles', () => {
  const choices = windowChoices(['a', 'b'].map((token) => ({ token, title: 'Editor' })))
  const attachWindow = vi.fn()
  acquire({ attachWindow } as unknown as Window['sanas']['screenCapture'], 7, choices[1].choice)
  expect(attachWindow).toHaveBeenCalledWith(7, 'b')
})
