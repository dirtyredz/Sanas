import { useEffect, useRef, useState } from 'react'

type ComposeBridge = Pick<Window['sanas']['overlay'], 'onCompose' | 'composerReady'>

/** Installs the compose listener, then tells main the overlay is ready. The order matters:
 *  main holds a cold-start Ask intent until `composerReady` and delivers it at once. */
export function connectComposerActivation(bridge: ComposeBridge, activate: () => void): () => void {
  const remove = bridge.onCompose(activate)
  void bridge.composerReady().catch(() => {})
  return remove
}

/** Keep a cold-start focus request until the composer is enabled. */
export function useComposerActivation(
  close: () => void,
  input: React.RefObject<HTMLTextAreaElement | null>,
  available: boolean,
): void {
  const [pendingFocus, setPendingFocus] = useState(false)
  const closePopoverRef = useRef(close)
  closePopoverRef.current = close
  useEffect(
    () =>
      connectComposerActivation(window.sanas.overlay, () => {
        closePopoverRef.current()
        setPendingFocus(true)
      }),
    [],
  )
  useEffect(() => {
    if (!pendingFocus || !available) return
    const frame = requestAnimationFrame(() => {
      input.current?.focus()
      setPendingFocus(false)
    })
    return () => cancelAnimationFrame(frame)
  }, [pendingFocus, available, input])
}
