import { existsSync } from 'node:fs'
import { join, sep } from 'node:path'
import { expect, it } from 'vitest'
import { buildOutputPath } from './build-output'

it('resolves from the app root, independent of the calling file location', () => {
  const p = buildOutputPath('/app.asar', 'renderer', 'index.html')
  expect(p.split(sep).join('/')).toBe('/app.asar/out/renderer/index.html')
})

it('points at the files the build emits (skipped when out/ is not built)', () => {
  const out = join(process.cwd(), 'out')
  if (!existsSync(out)) return
  for (const rel of [
    ['renderer', 'index.html'],
    ['preload', 'index.js'],
    ['main', 'history-worker.js'],
  ]) {
    expect(existsSync(buildOutputPath(process.cwd(), ...rel)), rel.join('/')).toBe(true)
  }
})
