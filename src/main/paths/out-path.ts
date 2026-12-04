import { app } from 'electron'
import { appAssetPath, buildOutputPath } from './build-output'

/** A path inside the build output (`out/`) of the running app. */
export const outPath = (...segments: string[]): string =>
  buildOutputPath(app.getAppPath(), ...segments)

/** A file under the app root's `assets/` (dev: project root, packaged: inside the asar). */
export const assetPath = (...segments: string[]): string =>
  appAssetPath(app.getAppPath(), ...segments)
