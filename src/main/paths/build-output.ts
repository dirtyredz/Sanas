import { join } from 'node:path'

/** Build-output locations resolved from an app root (project root in dev, `resources/app.asar`
 *  packaged). Never from `__dirname`: rollup moves shared main code into `out/main/chunks/`,
 *  so a `__dirname`-relative path depends on which chunk holds it. */
export function buildOutputPath(root: string, ...segments: string[]): string {
  return join(root, 'out', ...segments)
}

/** Packaged assets that ship inside the app root (`assets/`, listed in electron-builder `files`). */
export function appAssetPath(root: string, ...segments: string[]): string {
  return join(root, 'assets', ...segments)
}
