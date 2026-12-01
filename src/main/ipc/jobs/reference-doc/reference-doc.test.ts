import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { expect, it } from 'vitest'

// The reference doc is read from disk only on an explicit Import click: the reader module may
// be imported by the IPC import handler and nothing else (no timers, watchers, startup or
// meeting-start reads).
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

it('only the IPC import handler can reach the reference-doc file reader', () => {
  const root = resolve('src')
  const users = sources(root)
    .filter((path) =>
      /reference-doc\/import-file|importReferenceDocFile/.test(readFileSync(path, 'utf8')),
    )
    .map((path) => relative(root, path).split(sep).join('/'))
    .sort()
  expect(users).toEqual([
    'main/ipc/jobs/reference-doc/reference-doc.ts',
    'main/services/jobs/reference-doc/import-file.ts',
  ])
})
