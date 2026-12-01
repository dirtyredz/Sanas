import { app } from 'electron'
import { buildOutputPath } from './build-output'

/** A path inside the build output (`out/`) of the running app. */
export const outPath = (...segments: string[]): string =>
  buildOutputPath(app.getAppPath(), ...segments)
