import type { IpcMainInvokeEvent } from 'electron'
import { isOverlaySender } from '../windows/overlay-window'

/** Wraps an invoke handler so only the overlay's renderer may call it; any other window gets
 *  `refusal` as the error. */
export function overlayOnly<A extends unknown[], T>(
  refusal: string,
  handler: (...args: A) => T,
): (event: IpcMainInvokeEvent, ...args: A) => T {
  return (event, ...args) => {
    if (!isOverlaySender(event.sender)) throw new Error(refusal)
    return handler(...args)
  }
}
