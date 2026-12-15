import {
  BrowserWindow,
  clipboard,
  desktopCapturer,
  dialog,
  nativeImage,
  type NativeImage,
} from 'electron'
import { readFile, stat } from 'fs/promises'
import { basename } from 'path'
import type { ImageInputDeps } from './image-input'
import type { WindowSourceDeps } from './window-sources'

// The Electron side of image input and window capture, bound at the composition root. The
// logic they feed (image-input.ts, window-sources.ts) is tested without Electron.

/** Main's PNG/JPEG picker (modal to `parent` when given), the clipboard and image decoding. */
export function electronImageInput(
  parent: () => BrowserWindow | null,
): ImageInputDeps<NativeImage> {
  return {
    pickFile: async () => {
      const options: Electron.OpenDialogOptions = {
        title: 'Attach an image',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
      }
      const owner = parent()
      const picked = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)
      const path = picked.canceled ? undefined : picked.filePaths[0]
      if (!path) return null
      const { size } = await stat(path)
      return { name: basename(path), size, read: () => readFile(path) }
    },
    readClipboard: () => clipboard.readImage(),
    decode: (bytes) => nativeImage.createFromBuffer(Buffer.from(bytes)),
  }
}

export function electronWindowSources(): WindowSourceDeps<NativeImage> {
  return {
    getSources: (options) => desktopCapturer.getSources(options),
    ownSourceIds: () =>
      BrowserWindow.getAllWindows()
        .filter((w) => !w.isDestroyed())
        .map((w) => w.getMediaSourceId()),
    now: () => Date.now(),
  }
}
