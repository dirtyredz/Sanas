import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { expect, it } from 'vitest'
import { appAssetPath } from '../paths/build-output'

const root = resolve(__dirname, '../../..')
const builder = readFileSync(resolve(root, 'electron-builder.yml'), 'utf8')

it('ships the window icon and every icon electron-builder references', () => {
  expect(existsSync(appAssetPath(root, 'app-icon.png'))).toBe(true)
  expect(builder).toContain('assets/app-icon.png')
  const refs = [...builder.matchAll(/build\/(icon\.\w+)/g)].map((m) => m[1])
  expect(refs.length).toBeGreaterThan(0)
  for (const name of refs) expect(existsSync(resolve(root, 'build', name))).toBe(true)
})

it('icon.ico holds PNG frames from 16 to 256', () => {
  const ico = readFileSync(resolve(root, 'build/icon.ico'))
  expect(ico.readUInt16LE(2)).toBe(1)
  const count = ico.readUInt16LE(4)
  const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256)
  expect(sizes[0]).toBe(16)
  expect(sizes.at(-1)).toBe(256)
})
