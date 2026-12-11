import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { main, selectPrune } from './run-store.mjs'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
const temp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'sanas-run-store-'))
  dirs.push(d)
  return d
}

it('stores matched files flat under the run key and fetches them back', async () => {
  const work = temp()
  const cache = temp()
  mkdirSync(join(work, 'release'))
  writeFileSync(join(work, 'release', 'Sanas-1.exe'), 'exe')
  writeFileSync(join(work, 'release', 'latest.yml'), 'yml')
  writeFileSync(join(work, 'release', 'ignored.txt'), 'no')
  const env = { SANAS_CI_CACHE: cache, GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1' }
  const lines: string[] = []
  await main(
    [
      'put',
      '--name',
      'release-candidate',
      '--from',
      join(work, 'release', '*.exe'),
      '--from',
      join(work, 'release', 'latest.yml'),
    ],
    env,
    (l: string) => lines.push(l),
  )
  expect(lines).toContain('key=42-1')
  const out = join(work, 'candidate')
  await main(['get', '--name', 'release-candidate', '--key', '42-1', '--to', out], env, () => {})
  expect(readdirSync(out).sort()).toEqual(['Sanas-1.exe', 'latest.yml'])
})

it('fails when the run folder was never stored', async () => {
  const env = { SANAS_CI_CACHE: temp() }
  await expect(
    main(['get', '--name', 'release-candidate', '--key', '9-1', '--to', temp()], env, () => {}),
  ).rejects.toThrow(/no release-candidate/)
})

it('prunes run folders older than 3 days or beyond the newest 10', () => {
  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  const fresh = Array.from({ length: 11 }, (_, i) => ({
    key: `${i + 1}-1`,
    mtimeMs: now - i * 1000,
  }))
  expect(selectPrune(fresh, { now })).toEqual(['11-1'])
  expect(selectPrune([{ key: '5-1', mtimeMs: now - 4 * day }], { now })).toEqual(['5-1'])
})
