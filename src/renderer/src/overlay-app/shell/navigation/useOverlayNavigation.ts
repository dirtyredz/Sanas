import { useCallback, useEffect, useState } from 'react'
import { overlayShortcut } from './overlay-shortcuts'

export type Popover =
  | 'image'
  | 'windows'
  | 'preferences'
  | 'context'
  | 'capture'
  | 'status'
  | 'actions'
  | 'pins'
  | 'steering'
export type OverlayNavigationModel = ReturnType<typeof useOverlayNavigation>

export function useOverlayNavigation(
  meetingId: number | null,
  suggestions: React.RefObject<HTMLDivElement | null>,
  composer: React.RefObject<HTMLTextAreaElement | null>,
) {
  const [popover, setPopover] = useState<Popover | null>(null)
  const close = useCallback(() => setPopover(null), [])
  useEffect(() => {
    close()
  }, [meetingId, close])
  useEffect(() => {
    const trigger = () =>
      document.querySelector<HTMLButtonElement>('[aria-controls="ov-' + popover + '"]')
    const panel = popover && document.getElementById('ov-' + popover)
    if (panel) (panel.querySelector<HTMLElement>('input, textarea') ?? panel).focus()
    const outside = (e: PointerEvent) => {
      if (panel && !panel.contains(e.target as Node) && !trigger()?.contains(e.target as Node))
        close()
    }
    const key = (e: KeyboardEvent) => {
      const action = overlayShortcut(e)
      if (!action) return
      e.preventDefault()
      if (action === 'escape') {
        if (popover) {
          close()
          trigger()?.focus()
        } else void window.sanas.overlay.releaseFocus()
      } else if (action === 'chat' || action === 'suggestions') {
        close()
        const target = action === 'chat' ? composer : suggestions
        target.current?.focus()
      } else setPopover(popover === action ? null : action)
    }
    window.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
    }
  }, [popover, close, composer, suggestions])
  return {
    popover,
    close,
    trigger: (name: Popover) => ({
      'aria-haspopup': 'dialog' as const,
      'aria-controls': 'ov-' + name,
      'aria-expanded': popover === name,
      onClick: () => setPopover(popover === name ? null : name),
    }),
  }
}
